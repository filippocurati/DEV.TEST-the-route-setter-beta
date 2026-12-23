import {
  Box3,
  BufferAttribute,
  Color,
  DirectionalLight,
  HemisphereLight,
  LinearSRGBColorSpace,
  MOUSE,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
  WebGLRenderer,
  BufferGeometry,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { LocalCorrection } from '../api/types';
import { clickToNdc, fitCamera, holdMmToView, pickHoldPoint, type CameraFit } from './viewFrame';
import { BASE_EPSILON_M, GLOSSY, GRIP_ROUGHNESS, buildZoneMesh, groupedIndex, taubinSmooth, type SmoothingStrength, type ZoneMaterialSpec, type ZoneMesh } from './zones';

/** Modalità di colore del visualizzatore: scansione, colore finale (con le zone, se usate), parti ricostruite, zone. */
export type ColorMode = 'scan' | 'final' | 'reconstructed' | 'zones';

/**
 * Zone da mostrare: etichette per triangolo, per il colore finale i materiali come nell'export e le passate di
 * levigatura della zona lucida (0 o assenti: forma di <code>recon.ply</code>). Con la levigatura, "Colore finale" e
 * "Zone" mostrano la forma levigata; scansione e parti ricostruite restano sulla forma di <code>recon.ply</code>.
 */
export interface ZoneAppearance {
  labels: ArrayLike<number>;
  materials: readonly ZoneMaterialSpec[];
  smoothing?: number;
  /** Intensità: "normale" (Taubin, predefinita) o "forte" (laplaciano). */
  strength?: SmoothingStrength;
  /**
   * Aspetto finale del server (<code>GET …/appearance</code>, colori dalla foto compresi): id del materiale per
   * triangolo (0 grip, 1 lucido, ≥ 2 colore dalla foto su una selezione). Se c'è, il colore finale usa questi
   * materiali al posto di <code>materials</code>; <code>labels</code> resta per la modalità "zone" e la levigatura.
   */
  triangleMaterial?: ArrayLike<number> | null;
  /** Materiali dell'aspetto finale, per id (vedi <code>triangleMaterial</code>). */
  finalMaterials?: readonly FinalMaterialSpec[];
}

/** Materiale dell'aspetto finale con il suo id (0 grip, 1 lucido, ≥ 2 colore dalla foto). */
export interface FinalMaterialSpec {
  id: number;
  name: string;
  /** RGB lineare. */
  color: [number, number, number];
  roughness: number;
}

/** Triangolo sotto il cursore: indice (come in <code>zones.json</code>) e punto in metri della vista. */
export interface TriangleHit {
  triangle: number;
  point: [number, number, number];
}

/** Campo di vista delle camere, in gradi. */
export const FOV_DEG = 30;

/** Lato dell'anteprima (§6.10). */
export const PREVIEW_WIDTH = 1280;
export const PREVIEW_HEIGHT = 720;

/** Modello caricato da <code>view.glb</code>, con i colori per ogni modalità. */
export interface LoadedHold {
  root: Object3D;
  meshes: Mesh[];
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
  /** Dati delle zone, preparati alla prima richiesta (<code>zoneData</code>). */
  zones?: ZoneModelState;
}

/** Stato delle zone di un modello: geometria originale, copie per le zone e per i due materiali. */
export interface ZoneModelState {
  mesh: Mesh;
  original: BufferGeometry;
  baseMaterial: MeshStandardMaterial;
  index: Uint32Array;
  /** Colori di scansione lineari, 3 per vertice. */
  colors: Float32Array | null;
  /** 1 per i vertici ricostruiti. */
  reconstructed: Float32Array | null;
  /** 1 per i vertici sopra la zona lucida resa superficie tesa (attributo _FILLED); null se il passo era spento. */
  filled: Float32Array | null;
  data: ZoneMesh;
  /** Posizioni originali (metri), 3 per vertice. */
  positions: Float32Array;
  painted: BufferGeometry | null;
  grouped: BufferGeometry | null;
  groupedLabels: Uint8Array | null;
  materials: MeshStandardMaterial[];
  /** Forma mostrata da "Colore finale" e "Zone": null = forma di recon.ply. */
  shape: Float32Array | null;
  /** Geometria della forma levigata (indici e attributi dell'originale, posizioni e normali nuove). */
  shaped: BufferGeometry | null;
  shapedFrom: Float32Array | null;
  /** Forma con cui sono state costruite le geometrie "zone" e "colore finale". */
  paintedShape: Float32Array | null;
  groupedShape: Float32Array | null;
  /** Ultima levigatura calcolata: chiave (passate ed etichette) e posizioni. */
  smoothCache: { key: string; positions: Float32Array | null } | null;
  /**
   * Forma di partenza (metri): la levigatura della presa calcolata nel browser, oppure null (forma di
   * <code>recon.ply</code>). "Colore finale" e "Zone" la mostrano sempre (come l'export); le altre modalità solo con
   * <code>baseShapeAllModes</code>.
   */
  baseShape: Float32Array | null;
  baseShapeAllModes: boolean;
  /** Numero che cambia a ogni nuova forma di partenza (entra nella chiave della levigatura della zona lucida). */
  baseShapeId: number;
  /** Triangoli nascosti (anteprima della gomma), 1 = nascosto; null = nessuno. */
  hidden: Uint8Array | null;
  filtered: BufferGeometry | null;
  /** Copia non indicizzata con un colore per triangolo (evidenziazioni dei riporti dalla foto). */
  tinted: BufferGeometry | null;
  tintedShape: Float32Array | null;
}

/** Chiave di una levigatura: passate, forma di partenza e impronta FNV-1a delle etichette. */
function smoothingKey(labels: ArrayLike<number>, iterations: number, strong: boolean, baseId: number): string {
  let hash = 0x811c9dc5;
  for (let t = 0; t < labels.length; t++) {
    hash ^= labels[t] === GLOSSY ? 1 : 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${iterations}:${strong ? 'forte' : 'normale'}:${labels.length}:${hash}:${baseId}`;
}

/**
 * Posizioni levigate (metri) per le etichette e le passate indicate, con la stessa funzione dell'export
 * (<code>taubinSmooth</code>), a partire dalla forma di partenza (levigatura della presa, se c'è); null senza
 * levigatura. Il risultato dell'ultima richiesta resta in memoria.
 */
export function smoothedPositions(model: LoadedHold, labels: ArrayLike<number>, iterations: number, strong = false): Float32Array | null {
  const state = zoneData(model);
  if (!state || !(iterations > 0) || labels.length !== state.data.triangleCount) return null;
  const key = smoothingKey(labels, iterations, strong, state.baseShapeId);
  if (state.smoothCache?.key !== key) {
    state.smoothCache = { key, positions: taubinSmooth(state.baseShape ?? state.positions, state.index, labels, iterations, BASE_EPSILON_M, strong) };
  }
  return state.smoothCache.positions;
}

let nextBaseShapeId = 1;

/**
 * Imposta la forma di partenza del modello (posizioni in metri, stesso ordine dei vertici di <code>view.glb</code>):
 * di solito la levigatura della presa. Con <code>allModes</code> la mostrano anche "Colori di scansione" e "Parti
 * ricostruite" (nel modale "Leviga"); altrimenti solo "Colore finale" e "Zone", come l'export. Va seguita da
 * <code>applyColorMode</code>. Restituisce false se il numero dei vertici non corrisponde.
 */
export function setBaseShape(model: LoadedHold, positions: Float32Array | null, allModes = false): boolean {
  const state = zoneData(model);
  if (!state) return false;
  if (positions && positions.length !== state.positions.length) return false;
  if (state.baseShape !== positions) {
    state.baseShape = positions;
    state.baseShapeId = nextBaseShapeId++;
    state.smoothCache = null;
  }
  state.baseShapeAllModes = allModes;
  return true;
}

/** Nasconde i triangoli indicati (1 = nascosto; null = nessuno): anteprima della gomma. Va seguita da <code>applyColorMode</code>. */
export function setHiddenTriangles(model: LoadedHold, hidden: Uint8Array | null): void {
  const state = zoneData(model);
  if (state) state.hidden = hidden && hidden.some((value) => value !== 0) ? hidden : null;
}

/** Geometria con la forma indicata: l'originale, oppure una copia con le posizioni levigate e le normali ricalcolate. */
function shapedGeometry(state: ZoneModelState, shape: Float32Array | null): BufferGeometry {
  if (!shape) return state.original;
  if (state.shaped && state.shapedFrom === shape) return state.shaped;
  state.shaped?.dispose();
  const geometry = state.original.clone();
  geometry.setAttribute('position', new BufferAttribute(shape, 3));
  geometry.deleteAttribute('normal');
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  state.shaped = geometry;
  state.shapedFrom = shape;
  return geometry;
}

/**
 * Prepara i dati delle zone del modello (una sola primitiva, come <code>view.glb</code>): adiacenza, normali e colori
 * per triangolo. Il triangolo <code>t</code> è l'etichetta <code>t</code> di <code>zones.json</code>.
 */
export function zoneData(model: LoadedHold): ZoneModelState | null {
  if (model.zones) return model.zones;
  const mesh = model.meshes[0];
  if (!mesh) return null;
  const geometry = mesh.geometry as BufferGeometry;
  const position = geometry.getAttribute('position');
  const count = position.count;
  const index = geometry.index ? Uint32Array.from(geometry.index.array as ArrayLike<number>) : Uint32Array.from({ length: count }, (_, v) => v);
  const positions = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) positions.set([position.getX(v), position.getY(v), position.getZ(v)], v * 3);
  const scan = geometry.userData.scanColor as BufferAttribute | undefined;
  let colors: Float32Array | null = null;
  if (scan) {
    colors = new Float32Array(count * 3);
    for (let v = 0; v < count; v++) colors.set([scan.getX(v), scan.getY(v), scan.getZ(v)], v * 3);
  }
  const flag = geometry.getAttribute('_reconstructed') ?? geometry.getAttribute('_RECONSTRUCTED');
  const reconstructed = flag ? Float32Array.from({ length: count }, (_, v) => flag.getX(v)) : null;
  const filledFlag = geometry.getAttribute('_filled') ?? geometry.getAttribute('_FILLED');
  const filled = filledFlag ? Float32Array.from({ length: count }, (_, v) => filledFlag.getX(v)) : null;
  model.zones = {
    mesh,
    original: geometry,
    baseMaterial: mesh.material as MeshStandardMaterial,
    index,
    colors,
    reconstructed,
    filled,
    data: buildZoneMesh(positions, index, colors, 3),
    positions,
    painted: null,
    grouped: null,
    groupedLabels: null,
    materials: [],
    shape: null,
    shaped: null,
    shapedFrom: null,
    paintedShape: null,
    groupedShape: null,
    smoothCache: null,
    baseShape: null,
    baseShapeAllModes: false,
    baseShapeId: 0,
    hidden: null,
    filtered: null,
    tinted: null,
    tintedShape: null,
  };
  return model.zones;
}

/** Tinte delle zone nella modalità "zone" (RGB lineare), mescolate al colore di scansione. */
const GRIP_TINT = [0.05, 0.35, 0.95];
const GLOSSY_TINT = [1.0, 0.5, 0.0];
const TINT_WEIGHT = 0.8;

/** Aggiorna i colori della modalità "zone" (tutti, o solo i triangoli indicati). */
export function paintZoneColors(model: LoadedHold, labels: ArrayLike<number>, triangles?: Iterable<number>): void {
  const state = zoneData(model);
  if (!state) return;
  if (!state.painted || state.paintedShape !== state.shape) {
    // Prima volta o forma cambiata (levigatura): geometria rifatta e tutti i triangoli ridipinti.
    state.painted?.dispose();
    const painted = shapedGeometry(state, state.shape).toNonIndexed();
    painted.setAttribute('color', new BufferAttribute(new Float32Array(state.data.triangleCount * 9), 3));
    state.painted = painted;
    state.paintedShape = state.shape;
    triangles = undefined;
  }
  const attribute = state.painted.getAttribute('color') as BufferAttribute;
  const target = attribute.array as Float32Array;
  const paint = (t: number) => {
    const tint = labels[t] === GLOSSY ? GLOSSY_TINT : GRIP_TINT;
    for (let k = 0; k < 3; k++) {
      const v = state.index[t * 3 + k];
      for (let c = 0; c < 3; c++) {
        const scan = state.colors ? state.colors[v * 3 + c] : 0.5;
        target[(t * 3 + k) * 3 + c] = scan * (1 - TINT_WEIGHT) + tint[c] * TINT_WEIGHT;
      }
    }
  };
  if (triangles) for (const t of triangles) paint(t);
  else for (let t = 0; t < state.data.triangleCount; t++) paint(t);
  attribute.needsUpdate = true;
}

function disposeZoneMaterials(state: ZoneModelState): void {
  for (const material of state.materials) material.dispose();
  state.materials = [];
}

/** Materiale PBR di una zona come nell'export (§5.3). */
function zoneMaterial(spec: ZoneMaterialSpec): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: spec.roughness, metalness: 0, vertexColors: false });
  material.color = new Color().setRGB(spec.color[0], spec.color[1], spec.color[2], LinearSRGBColorSpace);
  material.name = spec.name;
  return material;
}

/** Colore finale con le zone: geometria con gli indici raggruppati per materiale, uno o due materiali come nell'export. */
function showFinalZones(state: ZoneModelState, zones: ZoneAppearance): void {
  disposeZoneMaterials(state);
  if (zones.triangleMaterial && zones.finalMaterials && zones.finalMaterials.length > 0 && zones.triangleMaterial.length === state.data.triangleCount) {
    showFinalMaterials(state, zones.triangleMaterial, zones.finalMaterials);
    return;
  }
  const labels = Uint8Array.from(zones.labels, (value) => (value === GLOSSY ? 1 : 0));
  const same = state.groupedLabels && state.groupedLabels.length === labels.length && state.groupedLabels.every((value, t) => value === labels[t]);
  if (!state.grouped || !same || state.groupedShape !== state.shape) {
    state.grouped?.dispose();
    const grouped = shapedGeometry(state, state.shape).clone();
    const { index, gripCount } = groupedIndex(state.index, labels);
    grouped.setIndex(new BufferAttribute(index, 1));
    grouped.clearGroups();
    grouped.addGroup(0, gripCount * 3, 0);
    grouped.addGroup(gripCount * 3, index.length - gripCount * 3, 1);
    state.grouped = grouped;
    state.groupedLabels = labels;
    state.groupedShape = state.shape;
  }
  const grip = zones.materials.find((item) => item.zone === 0);
  const glossy = zones.materials.find((item) => item.zone === 1);
  // Un materiale per gruppo; un gruppo vuoto non disegna nulla.
  state.materials = [zoneMaterial(grip ?? glossy!), zoneMaterial(glossy ?? grip!)];
  state.mesh.geometry = state.grouped;
  state.mesh.material = state.materials;
}

/**
 * Indici dei triangoli raggruppati per id del materiale, nell'ordine dei materiali indicati (come le primitive
 * dell'export); i triangoli con un id sconosciuto vanno nel primo gruppo.
 */
export function groupByMaterial(index: ArrayLike<number>, perTriangle: ArrayLike<number>, ids: readonly number[]): { index: Uint32Array; counts: number[] } {
  const triangles = Math.floor(index.length / 3);
  const slot = new Map<number, number>();
  ids.forEach((id, k) => slot.set(id, k));
  const counts = new Array<number>(ids.length).fill(0);
  const of = (t: number) => slot.get(perTriangle[t]) ?? 0;
  for (let t = 0; t < triangles; t++) counts[of(t)]++;
  const start = new Array<number>(ids.length).fill(0);
  for (let k = 1; k < ids.length; k++) start[k] = start[k - 1] + counts[k - 1];
  const result = new Uint32Array(triangles * 3);
  for (let t = 0; t < triangles; t++) {
    const k = of(t);
    const at = start[k]++ * 3;
    result[at] = index[t * 3];
    result[at + 1] = index[t * 3 + 1];
    result[at + 2] = index[t * 3 + 2];
  }
  return { index: result, counts };
}

/** Colore finale con i materiali del server (zone e colori dalla foto): un gruppo per materiale. */
function showFinalMaterials(state: ZoneModelState, perTriangle: ArrayLike<number>, materials: readonly FinalMaterialSpec[]): void {
  const ids = materials.map((item) => item.id);
  const key = Uint8Array.from(perTriangle, (value) => value & 0xff);
  const same = state.groupedLabels && state.groupedLabels.length === key.length && state.groupedLabels.every((value, t) => value === key[t]) && state.grouped?.userData.materialIds === ids.join(',');
  if (!state.grouped || !same || state.groupedShape !== state.shape) {
    state.grouped?.dispose();
    const grouped = shapedGeometry(state, state.shape).clone();
    const { index, counts } = groupByMaterial(state.index, perTriangle, ids);
    grouped.setIndex(new BufferAttribute(index, 1));
    grouped.clearGroups();
    let start = 0;
    counts.forEach((count, k) => {
      grouped.addGroup(start * 3, count * 3, k);
      start += count;
    });
    grouped.userData = { ...grouped.userData, materialIds: ids.join(',') };
    state.grouped = grouped;
    state.groupedLabels = key;
    state.groupedShape = state.shape;
  }
  state.materials = materials.map((item) => zoneMaterial({ zone: item.id === 1 ? 1 : 0, name: item.id === 1 ? 'lucido' : 'grip', color: item.color, roughness: item.roughness }));
  state.mesh.geometry = state.grouped;
  state.mesh.material = state.materials;
}

/**
 * Evidenzia triangoli sopra i colori di scansione (riporti dalla foto): <code>flags[t]</code> = 0 nessuna tinta,
 * altrimenti l'indice (1-based) in <code>tints</code>. Usa una copia non indicizzata della forma mostrata; va chiamata
 * dopo <code>applyColorMode(…, 'scan')</code>. Con <code>flags</code> null non fa nulla.
 */
export function showTriangleTints(model: LoadedHold, flags: ArrayLike<number> | null, tints: readonly (readonly number[])[], weight = 0.65): void {
  const state = zoneData(model);
  if (!state || !flags || flags.length !== state.data.triangleCount) return;
  if (!state.tinted || state.tintedShape !== state.shape) {
    state.tinted?.dispose();
    const tinted = shapedGeometry(state, state.shape).toNonIndexed();
    tinted.setAttribute('color', new BufferAttribute(new Float32Array(state.data.triangleCount * 9), 3));
    state.tinted = tinted;
    state.tintedShape = state.shape;
  }
  const attribute = state.tinted.getAttribute('color') as BufferAttribute;
  const target = attribute.array as Float32Array;
  for (let t = 0; t < state.data.triangleCount; t++) {
    const tint = flags[t] > 0 ? tints[flags[t] - 1] : null;
    for (let k = 0; k < 3; k++) {
      const v = state.index[t * 3 + k];
      for (let c = 0; c < 3; c++) {
        const scan = state.colors ? state.colors[v * 3 + c] : 0.6;
        target[(t * 3 + k) * 3 + c] = tint ? scan * (1 - weight) + tint[c] * weight : scan;
      }
    }
  }
  attribute.needsUpdate = true;
  state.mesh.geometry = state.tinted;
  const material = state.baseMaterial;
  material.vertexColors = true;
  material.color = new Color(0xffffff);
  material.roughness = 0.75;
  material.needsUpdate = true;
  applyHidden(state);
}

/**
 * Evidenzia vertici sopra la modalità attuale (spigoli protetti, area della levigatura): <code>flags[v]</code> = 0
 * nessuna tinta, altrimenti l'indice (1-based) in <code>tints</code>. Va chiamata dopo <code>applyColorMode</code> con
 * "Colori di scansione" o "Parti ricostruite".
 */
export function showVertexTints(model: LoadedHold, flags: ArrayLike<number> | null, tints: readonly (readonly number[])[], weight = 0.8): void {
  const state = zoneData(model);
  if (!state || !flags) return;
  const geometry = state.mesh.geometry as BufferGeometry;
  const current = geometry.getAttribute('color');
  const count = state.positions.length / 3;
  if (!current || flags.length !== count) return;
  const colors = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) {
    const tint = flags[v] > 0 ? tints[flags[v] - 1] : null;
    for (let c = 0; c < 3; c++) {
      const base = current.getComponent(v, c);
      colors[v * 3 + c] = tint ? base * (1 - weight) + tint[c] * weight : base;
    }
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const material = state.mesh.material as MeshStandardMaterial;
  material.vertexColors = true;
  material.color = new Color(0xffffff);
  material.needsUpdate = true;
}

/** Applica i triangoli nascosti (gomma) alla geometria mostrata, tranne che al colore finale con più materiali. */
function applyHidden(state: ZoneModelState): void {
  const hidden = state.hidden;
  if (!hidden) return;
  const current = state.mesh.geometry as BufferGeometry;
  if (current === state.grouped || current === state.filtered) return;
  const filtered = new BufferGeometry();
  for (const name of Object.keys(current.attributes)) filtered.setAttribute(name, current.getAttribute(name));
  filtered.userData = current.userData;
  const triangles = hidden.length;
  let kept = 0;
  for (let t = 0; t < triangles; t++) if (!hidden[t]) kept++;
  const index = new Uint32Array(kept * 3);
  let k = 0;
  for (let t = 0; t < triangles; t++) {
    if (hidden[t]) continue;
    for (let c = 0; c < 3; c++) index[k++] = current.index ? (current.index.getX(t * 3 + c) as number) : t * 3 + c;
  }
  filtered.setIndex(new BufferAttribute(index, 1));
  filtered.computeBoundingBox();
  filtered.computeBoundingSphere();
  // Gli attributi sono condivisi: liberare la copia precedente toglie dalla GPU anche loro, che three.js ricarica al
  // prossimo disegno; senza, l'indice della copia resterebbe sulla GPU a ogni aggiornamento (anteprima della gomma).
  const previous = state.filtered;
  state.filtered = filtered;
  state.mesh.geometry = filtered;
  previous?.dispose();
}

const loader = new GLTFLoader();

/** Carica <code>view.glb</code> senza trasformazioni: le coordinate restano quelle del file (metri della presa). */
export async function loadHoldModel(url: string): Promise<LoadedHold> {
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  root.traverse((object) => {
    if ((object as Mesh).isMesh) {
      const mesh = object as Mesh;
      const geometry = mesh.geometry as BufferGeometry;
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      const scan = geometry.getAttribute('color');
      if (scan) geometry.userData.scanColor = scan;
      mesh.material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0, vertexColors: Boolean(scan) });
      meshes.push(mesh);
    }
  });
  const box = new Box3().setFromObject(root);
  return { root, meshes, min: { ...box.min }, max: { ...box.max } };
}

/**
 * Colori di un vertice ricostruito (arancio), sopra la zona lucida resa superficie tesa (verde acqua) e misurato
 * (grigio) nella modalità "parti ricostruite".
 */
const RECONSTRUCTED = [0.9, 0.35, 0.05];
const FILLED = [0.0, 0.55, 0.5];
const MEASURED = [0.55, 0.55, 0.55];
/** Richiusura dopo la gomma (attributo _ERASED) e forma dalla foto (_SHAPED). */
const ERASED = [0.55, 0.1, 0.75];
const SHAPED = [0.1, 0.3, 0.85];

/**
 * Applica una modalità di colore. <code>finalLinear</code> è il colore finale in RGB lineare. <code>zones</code>, se
 * presente, dà al colore finale i materiali grip e lucido come nell'export ed è richiesto dalla modalità "zone".
 * Senza zone il colore finale ha la ruvidità del grip (0,9), come l'export a finitura unica.
 */
export function applyColorMode(
  model: LoadedHold,
  mode: ColorMode,
  finalLinear: readonly number[] | null | undefined,
  zones: ZoneAppearance | null = null,
): void {
  const state = model.zones;
  if (state) {
    // Torna alla geometria e al materiale originali; le modalità con le zone li sostituiscono sotto.
    disposeZoneMaterials(state);
    state.mesh.geometry = state.original;
    state.mesh.material = state.baseMaterial;
    // Forma mostrata: colore finale e zone partono dalla forma di partenza (levigatura della presa) e aggiungono la
    // levigatura della zona lucida; le altre modalità mostrano recon.ply (o la forma di partenza, se richiesto).
    const base = state.baseShape;
    if (mode === 'zones' || mode === 'final') {
      state.shape = (zones ? smoothedPositions(model, zones.labels, zones.smoothing ?? 0, zones.strength === 'forte') : null) ?? base;
    } else {
      state.shape = state.baseShapeAllModes ? base : null;
    }
  }
  if (mode === 'zones' && zones) {
    const zoneState = zoneData(model);
    if (zoneState) {
      paintZoneColors(model, zones.labels);
      zoneState.mesh.geometry = zoneState.painted!;
      const material = zoneState.baseMaterial;
      material.vertexColors = true;
      material.color = new Color(0xffffff);
      material.roughness = 0.75;
      material.needsUpdate = true;
      applyHidden(zoneState);
      return;
    }
  }
  if (mode === 'final' && zones && (zones.materials.length > 0 || (zones.finalMaterials?.length ?? 0) > 0)) {
    const zoneState = zoneData(model);
    if (zoneState) {
      showFinalZones(zoneState, zones);
      return;
    }
  }
  for (const mesh of model.meshes) {
    if (state && mesh === state.mesh) mesh.geometry = shapedGeometry(state, state.shape);
    const geometry = mesh.geometry as BufferGeometry;
    const material = mesh.material as MeshStandardMaterial;
    const scan = geometry.userData.scanColor as BufferAttribute | undefined;
    material.roughness = mode === 'final' ? GRIP_ROUGHNESS : 0.75;
    if (mode === 'final' || mode === 'zones' || !scan) {
      material.vertexColors = false;
      if (scan) geometry.setAttribute('color', scan);
      const [r, g, b] = finalLinear && finalLinear.length >= 3 ? finalLinear : [0.5, 0.5, 0.5];
      material.color = mode === 'final' || mode === 'zones' ? new Color().setRGB(r, g, b, LinearSRGBColorSpace) : new Color(0xbbbbbb);
    } else if (mode === 'scan') {
      geometry.setAttribute('color', scan);
      material.vertexColors = true;
      material.color = new Color(0xffffff);
    } else {
      const flag = geometry.getAttribute('_reconstructed') ?? geometry.getAttribute('_RECONSTRUCTED');
      const filled = geometry.getAttribute('_filled') ?? geometry.getAttribute('_FILLED');
      const erased = geometry.getAttribute('_erased') ?? geometry.getAttribute('_ERASED');
      const shaped = geometry.getAttribute('_shaped') ?? geometry.getAttribute('_SHAPED');
      const count = geometry.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      for (let v = 0; v < count; v++) {
        const source =
          erased && erased.getX(v) > 0.5
            ? ERASED
            : shaped && shaped.getX(v) > 0.5
              ? SHAPED
              : filled && filled.getX(v) > 0.5
                ? FILLED
                : flag && flag.getX(v) > 0.5
                  ? RECONSTRUCTED
                  : MEASURED;
        colors.set(source, v * 3);
      }
      geometry.setAttribute('color', new BufferAttribute(colors, 3));
      material.vertexColors = true;
      material.color = new Color(0xffffff);
    }
    material.needsUpdate = true;
  }
  if (state) applyHidden(state);
}

function addLights(scene: Scene, camera: PerspectiveCamera): void {
  scene.add(new HemisphereLight(0xffffff, 0x444444, 1.6));
  const key = new DirectionalLight(0xffffff, 1.8);
  key.position.set(0.3, 0.6, 1);
  camera.add(key);
  scene.add(camera);
}

function applyFit(camera: PerspectiveCamera, fit: CameraFit): void {
  camera.position.set(fit.position.x, fit.position.y, fit.position.z);
  camera.up.set(fit.up.x, fit.up.y, fit.up.z);
  camera.near = fit.near;
  camera.far = fit.far;
  camera.lookAt(fit.target.x, fit.target.y, fit.target.z);
  camera.updateProjectionMatrix();
}

/**
 * Visualizzatore 3D di una presa: rotazione e zoom con il mouse, modalità di colore, segni delle correzioni locali,
 * clic sul modello che restituisce il punto nel riferimento della presa (mm). Fondo trasparente.
 */
export class HoldViewer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV_DEG, 1, 0.001, 10);
  private readonly controls: OrbitControls;
  private readonly markers: Mesh[] = [];
  private readonly resizeObserver: ResizeObserver;
  private model: LoadedHold | null = null;
  private frame = 0;
  private downAt: { x: number; y: number } | null = null;
  private painting = false;
  private paintMode = false;
  private hoverAt: { x: number; y: number } | null = null;
  private hoverFrame = 0;
  private cursor: Mesh | null = null;

  /** Puntatore sopra il modello (al più una volta per fotogramma): triangolo e punto, oppure null. */
  onHover: ((hit: TriangleHit | null) => void) | null = null;

  /** Chiamata a ogni clic (non trascinamento): punto cliccato in mm della presa, oppure null fuori dal modello. */
  onPick: ((mm: [number, number, number] | null) => void) | null = null;

  /** Chiamata a ogni clic (non trascinamento) con il triangolo sotto il cursore (strumenti delle zone). */
  onTrianglePick: ((hit: TriangleHit | null) => void) | null = null;

  /** Pennello: inizio, movimento e fine di un tratto con il tasto sinistro, quando il modo pennello è attivo. */
  onStroke: ((phase: 'start' | 'move' | 'end', hit: TriangleHit | null) => void) | null = null;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.classList.add('hold-canvas');
    addLights(this.scene, this.camera);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;
    this.controls.addEventListener('change', () => this.requestRender());
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', (event) => {
      this.downAt = { x: event.clientX, y: event.clientY };
      if (this.paintMode && event.button === 0 && this.onStroke) {
        this.painting = true;
        canvas.setPointerCapture(event.pointerId);
        this.onStroke('start', this.pickTriangle(event.clientX, event.clientY));
      }
    });
    canvas.addEventListener('pointermove', (event) => {
      if (this.painting && this.onStroke) {
        const hit = this.pickTriangle(event.clientX, event.clientY);
        this.onStroke('move', hit);
        this.onHover?.(hit);
        return;
      }
      if (!this.onHover || (this.downAt && !this.paintMode)) return;
      // Cursore del pennello: un calcolo per fotogramma.
      this.hoverAt = { x: event.clientX, y: event.clientY };
      if (!this.hoverFrame) {
        this.hoverFrame = requestAnimationFrame(() => {
          this.hoverFrame = 0;
          const at = this.hoverAt;
          if (at) this.onHover?.(this.pickTriangle(at.x, at.y));
        });
      }
    });
    canvas.addEventListener('pointerleave', () => {
      this.hoverAt = null;
      if (!this.painting) this.onHover?.(null);
    });
    canvas.addEventListener('pointerup', (event) => {
      const start = this.downAt;
      this.downAt = null;
      if (this.painting) {
        this.painting = false;
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
        this.onStroke?.('end', null);
        return;
      }
      if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4 || !this.model) return;
      if (this.onPick) this.onPick(pickHoldPoint(clickToNdc(event.clientX, event.clientY, canvas.getBoundingClientRect()), this.camera, this.model.root));
      if (this.onTrianglePick) this.onTrianglePick(this.pickTriangle(event.clientX, event.clientY));
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  /** Modello caricato. */
  get loaded(): LoadedHold | null {
    return this.model;
  }

  /**
   * Modo pennello: il tasto sinistro dipinge (<code>onStroke</code>), il destro ruota la vista, la rotella fa lo zoom.
   * Fuori dal modo pennello: sinistro ruota, destro sposta.
   */
  setPaintMode(enabled: boolean): void {
    this.paintMode = enabled;
    this.controls.mouseButtons = enabled
      ? { LEFT: -1 as unknown as MOUSE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE }
      : { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
    this.renderer.domElement.classList.toggle('painting', enabled);
  }

  /**
   * Triangolo del modello sotto un punto dello schermo. L'indice è quello di <code>view.glb</code> (e di
   * <code>zones.json</code>) nelle modalità che usano la geometria originale o quella delle zone.
   */
  pickTriangle(clientX: number, clientY: number): TriangleHit | null {
    if (!this.model) return null;
    const ndc = clickToNdc(clientX, clientY, this.renderer.domElement.getBoundingClientRect());
    const raycaster = new Raycaster();
    raycaster.setFromCamera(new Vector2(ndc.x, ndc.y), this.camera);
    this.model.root.updateMatrixWorld(true);
    const hit = raycaster.intersectObject(this.model.root, true)[0];
    if (!hit || hit.faceIndex == null) return null;
    return { triangle: hit.faceIndex, point: [hit.point.x, hit.point.y, hit.point.z] };
  }

  /** Mostra un modello (sostituisce il precedente) e lo inquadra. */
  show(model: LoadedHold): void {
    if (this.model) this.scene.remove(this.model.root);
    this.model = model;
    this.scene.add(model.root);
    this.fit();
  }

  /** Inquadra il modello. */
  fit(): void {
    if (!this.model) return;
    const fit = fitCamera(this.model.min, this.model.max, FOV_DEG, this.camera.aspect);
    applyFit(this.camera, fit);
    this.controls.target.set(fit.target.x, fit.target.y, fit.target.z);
    this.controls.update();
    this.requestRender();
  }

  /** Disegna le correzioni locali come sfere semitrasparenti del loro raggio. */
  setCorrections(corrections: readonly LocalCorrection[], pending: { center: number[]; radiusMm: number } | null = null): void {
    for (const marker of this.markers) {
      this.scene.remove(marker);
      marker.geometry.dispose();
      (marker.material as MeshStandardMaterial).dispose();
    }
    this.markers.length = 0;
    const items = [...corrections.map((item) => ({ ...item, pending: false })), ...(pending ? [{ mode: 'fill' as const, ...pending, pending: true }] : [])];
    for (const item of items) {
      const color = item.pending ? 0xffffff : item.mode === 'fill' ? 0x1f6feb : 0x2ea043;
      const sphere = new Mesh(
        new SphereGeometry(item.radiusMm / 1000, 24, 16),
        new MeshStandardMaterial({ color, transparent: true, opacity: item.pending ? 0.35 : 0.45, depthWrite: false }),
      );
      const position = holdMmToView(item.center);
      sphere.position.set(position.x, position.y, position.z);
      sphere.renderOrder = 2;
      this.markers.push(sphere);
      this.scene.add(sphere);
    }
    this.requestRender();
  }

  /**
   * Cursore del pennello: sfera semitrasparente del raggio vero (mm) centrata nel punto indicato (metri della vista);
   * dove taglia la superficie si vede l'impronta del pennello. <code>null</code> lo nasconde.
   */
  setCursor(point: readonly number[] | null, radiusMm = 1, color = 0xff3b30): void {
    if (!point) {
      if (this.cursor) this.cursor.visible = false;
      this.requestRender();
      return;
    }
    if (!this.cursor) {
      this.cursor = new Mesh(new SphereGeometry(1, 32, 20), new MeshStandardMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false }));
      this.cursor.renderOrder = 3;
      this.scene.add(this.cursor);
    }
    (this.cursor.material as MeshStandardMaterial).color.set(color);
    const r = radiusMm / 1000;
    this.cursor.scale.set(r, r, r);
    this.cursor.position.set(point[0], point[1], point[2]);
    this.cursor.visible = true;
    this.requestRender();
  }

  /** Ridisegna al prossimo fotogramma. */
  requestRender(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.renderer.render(this.scene, this.camera);
    });
  }

  private resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  /** Libera le risorse WebGL. */
  dispose(): void {
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.hoverFrame);
    if (this.cursor) {
      this.cursor.geometry.dispose();
      (this.cursor.material as MeshStandardMaterial).dispose();
    }
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.setCorrections([]);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

let previewRenderer: WebGLRenderer | null = null;

/**
 * Anteprima della presa (§6.10): PNG 1280×720 con canale alfa e fondo trasparente, nel colore finale (con le zone
 * grip e lucido come nell'export, se usate), senza piano d'appoggio né colore di fondo. Usa un solo renderer fuori
 * schermo per tutte le anteprime.
 */
export async function renderPreview(
  model: LoadedHold,
  finalLinear: readonly number[] | null | undefined,
  zones: ZoneAppearance | null = null,
): Promise<Blob> {
  if (!previewRenderer) {
    previewRenderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
    previewRenderer.setPixelRatio(1);
    previewRenderer.setSize(PREVIEW_WIDTH, PREVIEW_HEIGHT, false);
  }
  const renderer = previewRenderer;
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  scene.background = null;
  const camera = new PerspectiveCamera(FOV_DEG, PREVIEW_WIDTH / PREVIEW_HEIGHT, 0.001, 10);
  addLights(scene, camera);
  applyColorMode(model, 'final', finalLinear, zones);
  const parent = model.root.parent;
  scene.add(model.root);
  try {
    applyFit(camera, fitCamera(model.min, model.max, FOV_DEG, PREVIEW_WIDTH / PREVIEW_HEIGHT, undefined, 1.08));
    renderer.clear(true, true, true);
    renderer.render(scene, camera);
    return await new Promise<Blob>((resolve, reject) =>
      renderer.domElement.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Anteprima non generata dal browser.'))), 'image/png'),
    );
  } finally {
    scene.remove(model.root);
    if (parent) parent.add(model.root);
  }
}
