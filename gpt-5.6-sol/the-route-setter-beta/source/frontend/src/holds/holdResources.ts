import { Box3, Group, LoadingManager, Material, Mesh, Object3D, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { fetchBinaryAsset, type HoldManifest } from '../api/holdApi';
import { AppError, toAppError } from '../errors/AppError';
import { applyHoldColor } from './holdColor';

/** Modello catalogo riutilizzabile, separato dalle trasformazioni delle istanze in scena. */
export interface HoldModelResource {
  readonly definition: HoldManifest;
  readonly template: Group;
  /** Clona la gerarchia grafica mantenendo condivise geometrie, materiali e texture. */
  createInstance(): Group;
  /** Decrementa i riferimenti e libera le risorse GPU soltanto all'ultimo utilizzatore. */
  dispose(): void;
}

/** Modello condiviso e conteggio delle risorse catalogo che ne mantengono la proprieta. */
interface CachedModel {
  readonly template: Group;
  references: number;
}

const modelCache = new Map<string, Promise<CachedModel>>();

/** Opzioni di caricamento di un modello del catalogo. */
export interface HoldModelOptions {
  /** Colore del set (`#RRGGBB`) applicato ai materiali; assente = materiali originali del GLB. */
  readonly color?: string | null;
}

/** Chiave di cache: lo stesso GLB con colori diversi produce template e materiali distinti. */
function modelCacheKey(modelUrl: string, color: string | null): string {
  return color ? `${modelUrl}#${color.toLowerCase()}` : modelUrl;
}

/** Carica on-demand un GLB e crea la risorsa modello del catalogo, eventualmente colorata col set. */
export async function loadHoldModel(definition: HoldManifest, options: HoldModelOptions = {}): Promise<HoldModelResource> {
  const color = options.color ?? null;
  const cacheKey = modelCacheKey(definition.modelUrl, color);
  let cachedPromise = modelCache.get(cacheKey);
  if (!cachedPromise) {
    cachedPromise = fetchBinaryAsset(definition.modelUrl).then(async (bytes) => {
      const modelUrl = new URL(definition.modelUrl, window.location.href);
      const assetBaseUrl = `${modelUrl.pathname.slice(0, modelUrl.pathname.lastIndexOf('/') + 1)}assets/`;
      const manager = new LoadingManager();
      let resourceFailed = false;
      assertSupportedGlb(bytes);
      // GLTFLoader puo risolvere il modello anche quando una texture non viene caricata.
      manager.onError = () => { resourceFailed = true; };
      const gltf = await new GLTFLoader(manager).parseAsync(bytes, assetBaseUrl);
      if (resourceFailed) {
        disposeObject3D(gltf.scene);
        throw new AppError('Impossibile caricare le risorse del modello della presa.', { category: 'AssetLoad' });
      }
      // Il template appartiene solo a questa chiave (URL + colore): colorarlo non tocca altri set.
      if (color) applyHoldColor(gltf.scene, color);
      return { template: gltf.scene, references: 0 };
    }).catch((error) => {
      modelCache.delete(cacheKey);
      throw toAppError(error, 'Impossibile leggere il modello della presa.', { category: 'AssetLoad' });
    });
    modelCache.set(cacheKey, cachedPromise);
  }
  const cached = await cachedPromise;
  cached.references += 1;
  let disposed = false;

  return {
    definition,
    template: cached.template,
    createInstance: () => {
      const instance = cached.template.clone(true);
      instance.name = `${definition.id}:instance`;
      instance.userData.holdModelId = definition.id;
      return instance;
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cached.references -= 1;
      if (cached.references === 0) {
        modelCache.delete(cacheKey);
        disposeObject3D(cached.template);
      }
    },
  };
}

/** Centra e inquadra un modello all'interno di una scena di dettaglio. */
export function normalizeForPreview(object: Object3D): { center: Vector3; size: Vector3 } {
  object.updateWorldMatrix(true, true);
  const bounds = new Box3().setFromObject(object);
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  object.position.sub(center);
  object.updateWorldMatrix(true, true);
  return { center: new Vector3(), size };
}

/** Rilascia geometrie, materiali e texture appartenenti a un modello non più usato. */
export function disposeObject3D(root: Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) {
      return;
    }
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach(disposeMaterial);
  });
  root.removeFromParent();
}

/** Rilascia un materiale e le texture eventualmente referenziate. */
function disposeMaterial(material: Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof Texture) {
      value.dispose();
    }
  }
  material.dispose();
}

const MAX_PIVOT_OFFSET_METERS = 0.002;
const MIN_HOLD_SIZE_METERS = 0.005;
const MAX_HOLD_SIZE_METERS = 3;

/**
 * Rifiuta con un messaggio esplicito i GLB che richiedono decoder non inclusi nell'applicazione
 * (Draco dichiarato, meshopt obbligatorio); contenuti non interpretabili restano al loader.
 */
export function assertSupportedGlb(bytes: ArrayBuffer): void {
  let compressed = false;
  try {
    const view = new DataView(bytes);
    // Intestazione GLB: magic "glTF", poi il primo chunk (JSON) da 20 byte in avanti.
    if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) return;
    const json: unknown = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, view.getUint32(12, true))));
    if (!json || typeof json !== 'object') return;
    const { extensionsUsed, extensionsRequired } = json as { extensionsUsed?: unknown; extensionsRequired?: unknown };
    compressed = (Array.isArray(extensionsUsed) && extensionsUsed.includes('KHR_draco_mesh_compression'))
      || (Array.isArray(extensionsRequired) && extensionsRequired.includes('EXT_meshopt_compression'));
  } catch {
    return;
  }
  if (compressed) {
    throw new AppError('GLB compresso (Draco o meshopt) non supportato: esporta il modello senza compressione.', { category: 'AssetLoad' });
  }
}

/**
 * Verifica che l'hull della presa sia utilizzabile senza correzioni: retro sul piano locale z=0
 * (entro 2 mm) e dimensione plausibile per un modello in metri (da 5 mm a 3 m).
 */
export function assertPlausibleHoldCollider(vertices: readonly number[]): void {
  const bounds = new Box3();
  for (let index = 0; index < vertices.length; index += 3) {
    bounds.expandByPoint(new Vector3(vertices[index], vertices[index + 1], vertices[index + 2]));
  }
  const size = bounds.getSize(new Vector3()).length();
  if (size < MIN_HOLD_SIZE_METERS || size > MAX_HOLD_SIZE_METERS) {
    const measured = size < 1 ? `${(size * 1000).toFixed(1)} mm` : `${size.toFixed(1)} m`;
    throw new AppError(
      `Dimensione della presa non plausibile: ${measured} (attesi da 5 mm a 3 m). Verifica che il modello sia in metri.`,
      { category: 'AssetLoad' },
    );
  }
  if (Math.abs(bounds.min.z) > MAX_PIVOT_OFFSET_METERS) {
    throw new AppError(
      `Il pivot della presa non e sul retro: la base dista ${(Math.abs(bounds.min.z) * 1000).toFixed(1)} mm dal piano di appoggio (massimo 2 mm). Correggi l'origine del modello.`,
      { category: 'AssetLoad' },
    );
  }
}
