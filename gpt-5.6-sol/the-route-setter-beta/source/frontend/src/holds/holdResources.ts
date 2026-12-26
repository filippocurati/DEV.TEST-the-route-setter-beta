import { Box3, Group, LoadingManager, Material, Mesh, Object3D, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { fetchBinaryAsset, type HoldManifest } from '../api/holdApi';
import { AppError, toAppError } from '../errors/AppError';
import { applyGlossReflections, isGlossEnvironment } from './glossEnvironment';
import { compareModelFingerprint, computeModelFingerprint } from './modelFingerprint';

/** Modello catalogo riutilizzabile, separato dalle trasformazioni delle istanze in scena. */
export interface HoldModelResource {
  readonly definition: HoldManifest;
  readonly template: Group;
  /**
   * Impronta `sha256:<hex>` dei byte GLB effettivamente ricevuti, calcolata una sola volta per download;
   * null se il browser non espone `crypto.subtle` e la coerenza con il collider non e verificabile.
   */
  readonly sourceFingerprint: string | null;
  /** Clona la gerarchia grafica mantenendo condivise geometrie, materiali e texture. */
  createInstance(): Group;
  /** Decrementa i riferimenti e libera le risorse GPU soltanto all'ultimo utilizzatore. */
  dispose(): void;
}

/** Modello condiviso e conteggio delle risorse catalogo che ne mantengono la proprieta. */
interface CachedModel {
  readonly template: Group;
  readonly sourceFingerprint: string | null;
  references: number;
}

const modelCache = new Map<string, Promise<CachedModel>>();
/** Promessa di cache da cui deriva ciascuna risorsa, per poterla escludere se il modello viene rifiutato. */
const resourceOrigins = new WeakMap<HoldModelResource, Promise<CachedModel>>();

/** Rimuove la voce di cache soltanto se e ancora quella indicata, senza toccare un download piu recente. */
function evictCachedModel(url: string, entry: Promise<CachedModel>): void {
  if (modelCache.get(url) === entry) modelCache.delete(url);
}

/** Carica on-demand un GLB e crea la risorsa modello del catalogo con i materiali originali. */
export async function loadHoldModel(definition: HoldManifest): Promise<HoldModelResource> {
  const cacheKey = definition.modelUrl;
  let cachedPromise = modelCache.get(cacheKey);
  if (!cachedPromise) {
    const entry: Promise<CachedModel> = fetchBinaryAsset(definition.modelUrl).then(async (bytes) => {
      const modelUrl = new URL(definition.modelUrl, window.location.href);
      const assetBaseUrl = `${modelUrl.pathname.slice(0, modelUrl.pathname.lastIndexOf('/') + 1)}assets/`;
      const manager = new LoadingManager();
      let resourceFailed = false;
      assertSupportedGlb(bytes);
      // Impronta dei byte ricevuti, una volta per download: condivisa da tutte le istanze del modello.
      const sourceFingerprint = await computeModelFingerprint(bytes);
      // GLTFLoader puo risolvere il modello anche quando una texture non viene caricata.
      manager.onError = () => { resourceFailed = true; };
      const gltf = await new GLTFLoader(manager).parseAsync(bytes, assetBaseUrl);
      if (resourceFailed) {
        disposeObject3D(gltf.scene);
        throw new AppError('Impossibile caricare le risorse del modello della presa.', { category: 'AssetLoad' });
      }
      applyGlossReflections(gltf.scene);
      return { template: gltf.scene, sourceFingerprint, references: 0 };
    }).catch((error) => {
      evictCachedModel(cacheKey, entry);
      throw toAppError(error, 'Impossibile leggere il modello della presa.', { category: 'AssetLoad' });
    });
    cachedPromise = entry;
    modelCache.set(cacheKey, cachedPromise);
  }
  const origin = cachedPromise;
  const cached = await origin;
  cached.references += 1;
  let disposed = false;

  const resource: HoldModelResource = {
    definition,
    template: cached.template,
    sourceFingerprint: cached.sourceFingerprint,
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
        evictCachedModel(cacheKey, origin);
        disposeObject3D(cached.template);
      }
    },
  };
  resourceOrigins.set(resource, origin);
  return resource;
}

/**
 * Verifica che il GLB ricevuto sia quello da cui il backend ha calcolato il collider (`sourceHash`).
 * In caso di differenza esclude subito il modello dalla cache (il prossimo caricamento lo riscarica)
 * e lancia un errore pubblico; il chiamante resta responsabile di `dispose()` sulla risorsa.
 * Restituisce `unverifiable` quando l'impronta non e calcolabile nel browser.
 */
export function assertModelMatchesCollider(model: HoldModelResource, colliderSourceHash: string): 'match' | 'unverifiable' {
  const check = compareModelFingerprint(model.sourceFingerprint, colliderSourceHash);
  if (check !== 'mismatch') return check;
  const origin = resourceOrigins.get(model);
  if (origin) evictCachedModel(model.definition.modelUrl, origin);
  throw new AppError(
    `Il modello grafico della presa ${model.definition.id} non corrisponde alla sua geometria fisica (collider): `
      + 'la presa non viene usata. Ricarica la pagina; se il problema persiste riavvia il server.',
    { category: 'AssetLoad', context: { resource: model.definition.id, event: 'model-collider-mismatch' } },
  );
}

/** Messaggio segnalato una sola volta quando il browser non consente di verificare modello e collider. */
export const UNVERIFIABLE_MODEL_MESSAGE = 'Verifica di coerenza fra modello grafico e geometria fisica delle prese non disponibile: '
  + 'il browser la consente solo in un contesto sicuro (https o localhost). Le prese vengono caricate senza verifica.';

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
    if (value instanceof Texture && !isGlossEnvironment(value)) {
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
