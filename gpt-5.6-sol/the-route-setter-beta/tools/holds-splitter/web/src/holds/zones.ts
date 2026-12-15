/**
 * Logica pura delle zone grip e lucido (§6.9): adiacenza dei triangoli, riempimento da un clic che si ferma agli spigoli
 * vivi e ai salti di colore, pennello, inversione, assegnazione di tutta la presa, annullamento locale, quote d'area e
 * colori dei materiali come nell'export (§5.3). Nessuna dipendenza da three.js: lavora su array.
 *
 * Il triangolo <code>t</code> è quello di indici <code>index[3t..3t+2]</code> di <code>view.glb</code>, che conserva
 * l'ordine di <code>recon.ply</code>: l'etichetta <code>t</code> è quella di <code>zones.json</code>.
 */

/** 0 = grip, 1 = lucido. */
export type ZoneLabel = 0 | 1;

export const GRIP: ZoneLabel = 0;
export const GLOSSY: ZoneLabel = 1;

/** Fattori dei materiali (§5.3), uguali a <code>HoldZones</code> in C#. */
export const GRIP_ROUGHNESS = 0.9;
export const GLOSSY_ROUGHNESS = 0.25;
export const GLOSSY_COLOR_FACTOR = 0.85;

/** Angolo oltre il quale lo spigolo tra due facce ferma il riempimento (§6.9). */
export const SHARP_EDGE_DEG = 25;

/** Tolleranza predefinita del riempimento: salto di colore massimo (ΔE CIE76) tra triangoli vicini. */
export const DEFAULT_FILL_TOLERANCE = 8;

/** Raggio predefinito del pennello, in mm. */
export const DEFAULT_BRUSH_RADIUS_MM = 4;

/** Dati geometrici di una mesh per gli strumenti delle zone. */
export interface ZoneMesh {
  triangleCount: number;
  /** Per triangolo e per lato (ab, bc, ca): triangolo adiacente, -1 se il lato non è condiviso da esattamente due triangoli. */
  adjacency: Int32Array;
  /** Normale unitaria per triangolo. */
  normals: Float32Array;
  /** Baricentro per triangolo, nelle unità delle posizioni. */
  centroids: Float32Array;
  /** Area per triangolo. */
  areas: Float32Array;
  /** Colore Lab medio per triangolo (dai colori di vertice lineari), oppure null senza colori. */
  labs: Float32Array | null;
}

/** Da RGB lineare (0–1) a CIE L*a*b* (D65): stessa formula di <code>LabColor.FromLinear</code> in C#. */
export function linearToLab(r: number, g: number, b: number): [number, number, number] {
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** Distanza CIE76 tra i colori Lab dei triangoli <code>a</code> e <code>b</code>. */
function deltaE(labs: Float32Array, a: number, b: number): number {
  const dl = labs[a * 3] - labs[b * 3];
  const da = labs[a * 3 + 1] - labs[b * 3 + 1];
  const db = labs[a * 3 + 2] - labs[b * 3 + 2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

/**
 * Prepara i dati degli strumenti. I vertici sono saldati per posizione, così l'adiacenza attraversa anche i vertici
 * duplicati (cuciture di colore o di normale). <code>colors</code>: RGB lineare per vertice, a passo
 * <code>colorStride</code> (3 o 4).
 */
export function buildZoneMesh(
  positions: ArrayLike<number>,
  index: ArrayLike<number>,
  colors: ArrayLike<number> | null = null,
  colorStride = 3,
): ZoneMesh {
  const triangleCount = Math.floor(index.length / 3);
  const vertexCount = Math.floor(positions.length / 3);
  const welded = new Int32Array(vertexCount);
  const byPosition = new Map<string, number>();
  for (let v = 0; v < vertexCount; v++) {
    const key = `${positions[v * 3]},${positions[v * 3 + 1]},${positions[v * 3 + 2]}`;
    let id = byPosition.get(key);
    if (id === undefined) {
      id = byPosition.size;
      byPosition.set(key, id);
    }
    welded[v] = id;
  }

  const adjacency = new Int32Array(triangleCount * 3).fill(-1);
  const edges = new Map<number, { first: number; second: number; uses: number }>();
  const weldedCount = byPosition.size;
  const edgeKey = (a: number, b: number) => (a < b ? a * weldedCount + b : b * weldedCount + a);
  for (let t = 0; t < triangleCount; t++) {
    for (let k = 0; k < 3; k++) {
      const a = welded[index[t * 3 + k]];
      const b = welded[index[t * 3 + ((k + 1) % 3)]];
      if (a === b) continue;
      const key = edgeKey(a, b);
      const entry = edges.get(key);
      const slot = t * 3 + k;
      if (!entry) edges.set(key, { first: slot, second: -1, uses: 1 });
      else {
        entry.uses += 1;
        if (entry.uses === 2) entry.second = slot;
      }
    }
  }
  for (const entry of edges.values()) {
    if (entry.uses === 2) {
      adjacency[entry.first] = Math.floor(entry.second / 3);
      adjacency[entry.second] = Math.floor(entry.first / 3);
    }
  }

  const normals = new Float32Array(triangleCount * 3);
  const centroids = new Float32Array(triangleCount * 3);
  const areas = new Float32Array(triangleCount);
  const labs = colors ? new Float32Array(triangleCount * 3) : null;
  for (let t = 0; t < triangleCount; t++) {
    const a = index[t * 3];
    const b = index[t * 3 + 1];
    const c = index[t * 3 + 2];
    const ux = positions[b * 3] - positions[a * 3];
    const uy = positions[b * 3 + 1] - positions[a * 3 + 1];
    const uz = positions[b * 3 + 2] - positions[a * 3 + 2];
    const vx = positions[c * 3] - positions[a * 3];
    const vy = positions[c * 3 + 1] - positions[a * 3 + 1];
    const vz = positions[c * 3 + 2] - positions[a * 3 + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    areas[t] = length / 2;
    if (length > 0) normals.set([nx / length, ny / length, nz / length], t * 3);
    for (let axis = 0; axis < 3; axis++) {
      centroids[t * 3 + axis] = (positions[a * 3 + axis] + positions[b * 3 + axis] + positions[c * 3 + axis]) / 3;
    }
    if (colors && labs) {
      const mean = [0, 1, 2].map((channel) => (colors[a * colorStride + channel] + colors[b * colorStride + channel] + colors[c * colorStride + channel]) / 3);
      labs.set(linearToLab(mean[0], mean[1], mean[2]), t * 3);
    }
  }
  return { triangleCount, adjacency, normals, centroids, areas, labs };
}

/** Opzioni del riempimento. */
export interface FillOptions {
  /** Angolo massimo tra le normali di due facce vicine, in gradi (predefinito 25). */
  maxAngleDeg?: number;
  /** Salto di colore massimo tra due triangoli vicini (ΔE); <code>Infinity</code> ignora il colore. */
  toleranceDeltaE?: number;
}

/**
 * Riempimento da un clic: i triangoli raggiungibili da <code>seed</code> passando da un triangolo a un vicino senza
 * attraversare spigoli vivi (angolo tra le facce oltre <code>maxAngleDeg</code>) né salti di colore oltre la
 * tolleranza. Il confronto è tra triangoli vicini: una sfumatura graduale non ferma il riempimento, un bordo netto sì.
 */
export function floodFill(mesh: ZoneMesh, seed: number, options: FillOptions = {}): number[] {
  if (seed < 0 || seed >= mesh.triangleCount) return [];
  const cosLimit = Math.cos(((options.maxAngleDeg ?? SHARP_EDGE_DEG) * Math.PI) / 180);
  const tolerance = options.toleranceDeltaE ?? DEFAULT_FILL_TOLERANCE;
  const visited = new Uint8Array(mesh.triangleCount);
  const result: number[] = [];
  const queue = [seed];
  visited[seed] = 1;
  const n = mesh.normals;
  while (queue.length > 0) {
    const t = queue.pop()!;
    result.push(t);
    for (let k = 0; k < 3; k++) {
      const other = mesh.adjacency[t * 3 + k];
      if (other < 0 || visited[other]) continue;
      const cos = n[t * 3] * n[other * 3] + n[t * 3 + 1] * n[other * 3 + 1] + n[t * 3 + 2] * n[other * 3 + 2];
      if (cos < cosLimit) continue;
      if (mesh.labs && Number.isFinite(tolerance) && deltaE(mesh.labs, t, other) > tolerance) continue;
      visited[other] = 1;
      queue.push(other);
    }
  }
  return result.sort((a, b) => a - b);
}

/**
 * Pennello: i triangoli connessi a <code>seed</code> con il baricentro entro <code>radius</code> da
 * <code>center</code> (stesse unità delle posizioni). La connessione evita di dipingere l'altro lato di una parete
 * sottile.
 */
export function brushTriangles(mesh: ZoneMesh, seed: number, center: readonly number[], radius: number): number[] {
  if (seed < 0 || seed >= mesh.triangleCount || !(radius > 0)) return [];
  const r2 = radius * radius;
  const inside = (t: number) => {
    const dx = mesh.centroids[t * 3] - center[0];
    const dy = mesh.centroids[t * 3 + 1] - center[1];
    const dz = mesh.centroids[t * 3 + 2] - center[2];
    return dx * dx + dy * dy + dz * dz <= r2;
  };
  const visited = new Uint8Array(mesh.triangleCount);
  const result: number[] = [seed];
  const queue = [seed];
  visited[seed] = 1;
  while (queue.length > 0) {
    const t = queue.pop()!;
    for (let k = 0; k < 3; k++) {
      const other = mesh.adjacency[t * 3 + k];
      if (other < 0 || visited[other]) continue;
      visited[other] = 1;
      if (inside(other)) {
        result.push(other);
        queue.push(other);
      }
    }
  }
  return result.sort((a, b) => a - b);
}

/** Quote d'area [grip, lucido]; [1, 0] senza area. */
export function zoneFractions(labels: ArrayLike<number>, areas: ArrayLike<number>): [number, number] {
  let grip = 0;
  let glossy = 0;
  for (let t = 0; t < labels.length; t++) {
    if (labels[t] === GLOSSY) glossy += areas[t];
    else grip += areas[t];
  }
  const total = grip + glossy;
  return total > 0 ? [grip / total, glossy / total] : [1, 0];
}

/** Modifica annullabile: triangoli toccati e valori precedenti. */
interface Edit {
  triangles: Int32Array;
  before: Uint8Array;
}

/**
 * Etichette in modifica con annullamento locale delle modifiche non salvate. Ogni operazione (riempimento, tratto di
 * pennello, inversione, assegnazione) è un passo annullabile; il salvataggio azzera la pila.
 */
export class ZoneEditor {
  private current: Uint8Array;
  private saved: Uint8Array;
  private readonly undoStack: Edit[] = [];
  private stroke: Map<number, number> | null = null;

  constructor(labels: ArrayLike<number>) {
    this.current = Uint8Array.from(labels, (value) => (value === GLOSSY ? GLOSSY : GRIP));
    this.saved = this.current.slice();
  }

  /** Etichette attuali (non modificarle direttamente). */
  get labels(): Uint8Array {
    return this.current;
  }

  /** Numero di passi annullabili. */
  get undoDepth(): number {
    return this.undoStack.length;
  }

  /** Vero se le etichette differiscono da quelle salvate (o caricate). */
  get dirty(): boolean {
    if (this.current.length !== this.saved.length) return true;
    for (let t = 0; t < this.current.length; t++) if (this.current[t] !== this.saved[t]) return true;
    return false;
  }

  /** Vero se tutti i triangoli hanno la stessa etichetta. */
  get uniform(): boolean {
    for (let t = 1; t < this.current.length; t++) if (this.current[t] !== this.current[0]) return false;
    return true;
  }

  /** Assegna <code>value</code> ai triangoli indicati come un passo annullabile. Restituisce quanti ne cambia. */
  paint(triangles: Iterable<number>, value: ZoneLabel): number {
    if (this.stroke) return this.paintInStroke(triangles, value);
    const changed: number[] = [];
    const before: number[] = [];
    for (const t of triangles) {
      if (t < 0 || t >= this.current.length || this.current[t] === value) continue;
      changed.push(t);
      before.push(this.current[t]);
      this.current[t] = value;
    }
    if (changed.length > 0) this.undoStack.push({ triangles: Int32Array.from(changed), before: Uint8Array.from(before) });
    return changed.length;
  }

  /** Inizia un tratto di pennello: le pennellate fino a <code>endStroke</code> sono un solo passo annullabile. */
  beginStroke(): void {
    this.endStroke();
    this.stroke = new Map();
  }

  /** Chiude il tratto di pennello. */
  endStroke(): void {
    const stroke = this.stroke;
    this.stroke = null;
    if (stroke && stroke.size > 0) {
      this.undoStack.push({ triangles: Int32Array.from(stroke.keys()), before: Uint8Array.from(stroke.values()) });
    }
  }

  private paintInStroke(triangles: Iterable<number>, value: ZoneLabel): number {
    let count = 0;
    for (const t of triangles) {
      if (t < 0 || t >= this.current.length || this.current[t] === value) continue;
      if (!this.stroke!.has(t)) this.stroke!.set(t, this.current[t]);
      this.current[t] = value;
      count++;
    }
    return count;
  }

  /** Tutta la presa a una sola finitura. */
  assignAll(value: ZoneLabel): number {
    return this.paint(Array.from({ length: this.current.length }, (_, t) => t), value);
  }

  /** Scambia le due zone con un clic. */
  swap(): number {
    this.endStroke();
    if (this.current.length === 0) return 0;
    const all = Int32Array.from({ length: this.current.length }, (_, t) => t);
    this.undoStack.push({ triangles: all, before: this.current.slice() });
    for (let t = 0; t < this.current.length; t++) this.current[t] = this.current[t] === GLOSSY ? GRIP : GLOSSY;
    return this.current.length;
  }

  /** Annulla l'ultimo passo non salvato. Restituisce falso se non c'è nulla da annullare. */
  undo(): boolean {
    this.endStroke();
    const edit = this.undoStack.pop();
    if (!edit) return false;
    for (let i = 0; i < edit.triangles.length; i++) this.current[edit.triangles[i]] = edit.before[i];
    return true;
  }

  /** Sostituisce tutte le etichette (proposta automatica) come un passo annullabile. */
  replaceAll(labels: ArrayLike<number>): void {
    this.endStroke();
    if (labels.length !== this.current.length) throw new Error('Numero di etichette diverso dal numero di triangoli.');
    const before = this.current.slice();
    this.current = Uint8Array.from(labels, (value) => (value === GLOSSY ? GLOSSY : GRIP));
    this.undoStack.push({ triangles: Int32Array.from({ length: before.length }, (_, t) => t), before });
  }

  /** Torna alle etichette salvate, senza annullamento. */
  discard(): void {
    this.stroke = null;
    this.current = this.saved.slice();
    this.undoStack.length = 0;
  }

  /** Segna le etichette attuali come salvate e azzera la pila di annullamento. */
  markSaved(labels: ArrayLike<number> = this.current): void {
    this.stroke = null;
    this.current = Uint8Array.from(labels, (value) => (value === GLOSSY ? GLOSSY : GRIP));
    this.saved = this.current.slice();
    this.undoStack.length = 0;
  }
}

/**
 * Media lineare escluso il 10% più scuro per luminanza (quantile con interpolazione lineare, come NumPy): stessa
 * regola del colore medio del worker e di <code>ZoneMeshTools.RobustMean</code>.
 */
export function robustMean(colors: readonly (readonly number[])[]): [number, number, number] | null {
  if (colors.length === 0) return null;
  const luminance = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  let threshold = -Infinity;
  if (colors.length >= 10) {
    const sorted = colors.map(luminance).sort((a, b) => a - b);
    const position = 0.1 * (sorted.length - 1);
    const low = Math.floor(position);
    const high = Math.min(low + 1, sorted.length - 1);
    threshold = sorted[low] + (sorted[high] - sorted[low]) * (position - low);
  }
  const sum = [0, 0, 0];
  let count = 0;
  for (const color of colors) {
    if (luminance(color) < threshold) continue;
    sum[0] += color[0];
    sum[1] += color[1];
    sum[2] += color[2];
    count++;
  }
  return count > 0 ? [sum[0] / count, sum[1] / count, sum[2] / count] : null;
}

/**
 * Colore medio lineare di ciascuna zona come in <code>ZoneMeshTools.ZoneMeanColors</code>: vertici non ricostruiti di
 * almeno un triangolo della zona. <code>reconstructed</code>: un valore per vertice, &gt; 0,5 se ricostruito.
 */
export function zoneMeanColors(
  index: ArrayLike<number>,
  labels: ArrayLike<number>,
  colors: ArrayLike<number>,
  colorStride: number,
  reconstructed: ArrayLike<number> | null,
): [[number, number, number] | null, [number, number, number] | null] {
  const vertexCount = Math.floor(colors.length / colorStride);
  const result: [[number, number, number] | null, [number, number, number] | null] = [null, null];
  for (const zone of [GRIP, GLOSSY]) {
    const member = new Uint8Array(vertexCount);
    for (let t = 0; t < labels.length; t++) {
      if ((labels[t] === GLOSSY ? GLOSSY : GRIP) !== zone) continue;
      member[index[t * 3]] = 1;
      member[index[t * 3 + 1]] = 1;
      member[index[t * 3 + 2]] = 1;
    }
    const candidates: number[][] = [];
    for (let v = 0; v < vertexCount; v++) {
      if (member[v] && !(reconstructed && reconstructed[v] > 0.5)) {
        candidates.push([colors[v * colorStride], colors[v * colorStride + 1], colors[v * colorStride + 2]]);
      }
    }
    result[zone] = robustMean(candidates);
  }
  return result;
}

/** Materiale di una zona come nell'export. */
export interface ZoneMaterialSpec {
  zone: ZoneLabel;
  name: 'grip' | 'lucido';
  /** RGB lineare (per il lucido già moltiplicato per 0,85). */
  color: [number, number, number];
  roughness: number;
}

/**
 * Materiali come in <code>HoldZones.Materials</code>: grip con il colore medio della zona e ruvidità 0,9; lucido con il
 * colore medio della zona × 0,85 e ruvidità 0,25. Una presa tutta in una zona usa il colore medio della presa
 * (<code>holdMean</code>). Una zona senza vertici misurati usa il colore medio della presa.
 */
export function zoneMaterials(
  labels: ArrayLike<number>,
  means: readonly ([number, number, number] | null)[],
  holdMean: readonly number[],
): ZoneMaterialSpec[] {
  let grip = 0;
  let glossy = 0;
  for (let t = 0; t < labels.length; t++) {
    if (labels[t] === GLOSSY) glossy++;
    else grip++;
  }
  const fallback: [number, number, number] = [holdMean[0] ?? 0.5, holdMean[1] ?? 0.5, holdMean[2] ?? 0.5];
  const scale = (c: readonly number[], f: number): [number, number, number] => [c[0] * f, c[1] * f, c[2] * f];
  const result: ZoneMaterialSpec[] = [];
  if (grip > 0) {
    result.push({ zone: GRIP, name: 'grip', color: glossy > 0 ? (means[GRIP] ?? fallback) : fallback, roughness: GRIP_ROUGHNESS });
  }
  if (glossy > 0) {
    result.push({ zone: GLOSSY, name: 'lucido', color: scale(grip > 0 ? (means[GLOSSY] ?? fallback) : fallback, GLOSSY_COLOR_FACTOR), roughness: GLOSSY_ROUGHNESS });
  }
  return result;
}

/** Indici dei triangoli riordinati: prima tutti i grip, poi tutti i lucidi (gruppi dei due materiali). */
export function groupedIndex(index: ArrayLike<number>, labels: ArrayLike<number>): { index: Uint32Array; gripCount: number } {
  const triangles = Math.floor(index.length / 3);
  const result = new Uint32Array(triangles * 3);
  let cursor = 0;
  let gripCount = 0;
  for (const zone of [GRIP, GLOSSY]) {
    for (let t = 0; t < triangles; t++) {
      if ((labels[t] === GLOSSY ? GLOSSY : GRIP) !== zone) continue;
      result[cursor++] = index[t * 3];
      result[cursor++] = index[t * 3 + 1];
      result[cursor++] = index[t * 3 + 2];
    }
    if (zone === GRIP) gripCount = cursor / 3;
  }
  return { index: result, gripCount };
}

/** Intensità della levigatura (come <code>ZoneSmoothing.Strengths</code>). */
export type SmoothingStrength = 'normale' | 'forte';

/** Passate massime della levigatura della zona lucida (come <code>ZoneSmoothing.MaxIterations</code>). */
export const MAX_GLOSSY_SMOOTHING = 100;

/** Fattori del filtro di Taubin, uguali a <code>ZoneSmoothing</code> in C#. */
export const TAUBIN_LAMBDA = 0.5;
export const TAUBIN_MU = -0.53;

/** Quota sotto la quale un vertice è della base: 1e-3 mm, cioè 1e-6 m nelle coordinate di <code>view.glb</code>. */
export const BASE_EPSILON_M = 1e-6;

/**
 * Levigatura della sola zona lucida: stessa funzione di <code>ZoneSmoothing.SmoothPositions</code> in C#, con le stesse
 * operazioni in doppia precisione nello stesso ordine. Si muovono solo i vertici (saldati per posizione) i cui
 * triangoli sono tutti lucidi e con Z &gt; <code>baseEpsilon</code>: confine, grip e base restano fermi. Ogni passata è
 * un passo λ e uno μ con il laplaciano uniforme; Z mai negativa. Restituisce le posizioni levigate (stessi vertici e
 * stesse unità dell'ingresso) oppure null se nessun vertice si muove o le passate sono 0. Con <code>strong</code>
 * (intensità "forte") ogni passata è il solo passo λ (laplaciano): appiattisce di più ma arrotonda e sgonfia.
 */
export function taubinSmooth(
  positions: ArrayLike<number>,
  index: ArrayLike<number>,
  labels: ArrayLike<number>,
  iterations: number,
  baseEpsilon: number,
  strong = false,
): Float32Array | null {
  if (!(iterations > 0)) return null;
  const vertexCount = Math.floor(positions.length / 3);
  const triangleCount = Math.floor(index.length / 3);
  const welded = new Int32Array(vertexCount);
  const byPosition = new Map<string, number>();
  for (let v = 0; v < vertexCount; v++) {
    const key = `${positions[v * 3]},${positions[v * 3 + 1]},${positions[v * 3 + 2]}`;
    let id = byPosition.get(key);
    if (id === undefined) {
      id = byPosition.size;
      byPosition.set(key, id);
    }
    welded[v] = id;
  }
  const count = byPosition.size;
  const current = new Float64Array(count * 3);
  for (let v = 0; v < vertexCount; v++) {
    for (let c = 0; c < 3; c++) current[welded[v] * 3 + c] = positions[v * 3 + c];
  }

  const touchesGrip = new Uint8Array(count);
  const touchesGlossy = new Uint8Array(count);
  const neighbors: (Set<number> | undefined)[] = new Array(count);
  for (let t = 0; t < triangleCount; t++) {
    const glossy = labels[t] === GLOSSY;
    for (let k = 0; k < 3; k++) {
      const a = welded[index[t * 3 + k]];
      const b = welded[index[t * 3 + ((k + 1) % 3)]];
      if (glossy) touchesGlossy[a] = 1;
      else touchesGrip[a] = 1;
      if (a === b) continue;
      (neighbors[a] ??= new Set()).add(b);
      (neighbors[b] ??= new Set()).add(a);
    }
  }

  const movable: number[] = [];
  const adjacency: Int32Array[] = new Array(count);
  for (let w = 0; w < count; w++) {
    const set = neighbors[w];
    if (touchesGlossy[w] && !touchesGrip[w] && current[w * 3 + 2] > baseEpsilon && set && set.size > 0) {
      movable.push(w);
      adjacency[w] = Int32Array.from(set).sort();
    }
  }
  if (movable.length === 0) return null;

  const next = new Float64Array(movable.length * 3);
  const step = (factor: number) => {
    for (let i = 0; i < movable.length; i++) {
      const w = movable[i];
      const around = adjacency[w];
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = 0; k < around.length; k++) sum += current[around[k] * 3 + c];
        const mean = sum / around.length;
        next[i * 3 + c] = current[w * 3 + c] + factor * (mean - current[w * 3 + c]);
      }
      if (next[i * 3 + 2] < 0) next[i * 3 + 2] = 0;
    }
    for (let i = 0; i < movable.length; i++) {
      const w = movable[i];
      current[w * 3] = next[i * 3];
      current[w * 3 + 1] = next[i * 3 + 1];
      current[w * 3 + 2] = next[i * 3 + 2];
    }
  };
  for (let pass = 0; pass < iterations; pass++) {
    step(TAUBIN_LAMBDA);
    if (!strong) step(TAUBIN_MU);
  }

  const result = new Float32Array(vertexCount * 3);
  for (let v = 0; v < vertexCount; v++) {
    for (let c = 0; c < 3; c++) result[v * 3 + c] = current[welded[v] * 3 + c];
  }
  return result;
}

/**
 * Passate di levigatura dal campo del modulo: intero tra 0 e 100 (vuoto = 0). Restituisce null se non valido.
 */
export function parseSmoothing(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return 0;
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value <= MAX_GLOSSY_SMOOTHING ? value : null;
}

/** Passate di regolarizzazione a voto di maggioranza (come <code>ZoneProposalOptions.SmoothingPasses</code>). */
export const MAJORITY_PASSES = 5;

/**
 * Voto di maggioranza tra triangoli adiacenti, come <code>ZoneMeshTools.MajoritySmooth</code> in C#: passate sincrone,
 * un triangolo prende l'etichetta della maggioranza dei vicini se diversa dalla sua (a parità resta). I triangoli in
 * <code>locked</code> non cambiano (ma votano).
 */
export function majoritySmooth(labels: Uint8Array, adjacency: Int32Array, passes: number, locked: Uint8Array | null = null): void {
  const next = new Uint8Array(labels.length);
  for (let pass = 0; pass < passes; pass++) {
    let changed = false;
    for (let t = 0; t < labels.length; t++) {
      let ones = 0;
      let zeros = 0;
      for (let k = 0; k < 3; k++) {
        const neighbor = adjacency[t * 3 + k];
        if (neighbor < 0) continue;
        if (labels[neighbor] === GLOSSY) ones++;
        else zeros++;
      }
      const own = labels[t];
      let value = own;
      if (!locked?.[t]) {
        if (own === GRIP && ones > zeros) value = GLOSSY;
        else if (own === GLOSSY && zeros > ones) value = GRIP;
      }
      next[t] = value;
      if (value !== own) changed = true;
    }
    labels.set(next);
    if (!changed) break;
  }
}

/**
 * Zone dalla scansione mancante ("Lucido dove manca la scansione"): lucido i triangoli con la maggioranza dei vertici
 * ricostruiti (<code>reconstructed</code> &gt; 0,5, dalla proprietà <code>reconstructed</code> di <code>recon.ply</code>
 * / attributo <code>_RECONSTRUCTED</code> di <code>view.glb</code>), grip gli altri; la base (triangoli con tutti i
 * vertici a Z ≤ <code>baseEpsilon</code>) resta grip. Poi il voto di maggioranza toglie le isole, base esclusa.
 */
export function labelsFromReconstructed(
  positions: ArrayLike<number>,
  index: ArrayLike<number>,
  reconstructed: ArrayLike<number>,
  adjacency: Int32Array,
  baseEpsilon: number,
  passes = MAJORITY_PASSES,
): Uint8Array {
  return labelsFromVertexFlags(positions, index, reconstructed, adjacency, baseEpsilon, passes);
}

/**
 * Zone dalla zona riempita ("Lucido dalla zona riempita"): lucido i triangoli con la maggioranza dei vertici sopra la
 * zona lucida resa superficie tesa dalla ricostruzione (<code>filled</code> &gt; 0,5, dalla proprietà <code>filled</code>
 * di <code>recon.ply</code> / attributo <code>_FILLED</code> di <code>view.glb</code>), grip gli altri; base esclusa e
 * voto di maggioranza come <code>labelsFromReconstructed</code>.
 */
export function labelsFromFilled(
  positions: ArrayLike<number>,
  index: ArrayLike<number>,
  filled: ArrayLike<number>,
  adjacency: Int32Array,
  baseEpsilon: number,
  passes = MAJORITY_PASSES,
): Uint8Array {
  return labelsFromVertexFlags(positions, index, filled, adjacency, baseEpsilon, passes);
}

/**
 * Lucido i triangoli con almeno 2 dei 3 vertici marcati (valore &gt; 0,5), grip gli altri; i triangoli con tutti i
 * vertici a Z ≤ <code>baseEpsilon</code> sono la base e restano grip anche durante il voto di maggioranza.
 */
export function labelsFromVertexFlags(
  positions: ArrayLike<number>,
  index: ArrayLike<number>,
  flags: ArrayLike<number>,
  adjacency: Int32Array,
  baseEpsilon: number,
  passes = MAJORITY_PASSES,
): Uint8Array {
  const triangleCount = Math.floor(index.length / 3);
  const labels = new Uint8Array(triangleCount);
  const base = new Uint8Array(triangleCount);
  for (let t = 0; t < triangleCount; t++) {
    let flagged = 0;
    let low = 0;
    for (let k = 0; k < 3; k++) {
      const v = index[t * 3 + k];
      if (flags[v] > 0.5) flagged++;
      if (positions[v * 3 + 2] <= baseEpsilon) low++;
    }
    base[t] = low === 3 ? 1 : 0;
    labels[t] = !base[t] && flagged >= 2 ? GLOSSY : GRIP;
  }
  majoritySmooth(labels, adjacency, passes, base);
  return labels;
}

/** Vero se almeno un vertice è marcato (valore &gt; 0,5). */
export function hasFlaggedVertex(flags: ArrayLike<number> | null | undefined): boolean {
  if (!flags) return false;
  for (let v = 0; v < flags.length; v++) if (flags[v] > 0.5) return true;
  return false;
}

/** Nota della proposta automatica: il messaggio del server, con la separazione se il messaggio non la riporta già. */
export function describeProposal(proposal: { message: string; separation: number; separationThreshold: number }): string {
  if (proposal.message.includes('separazione')) return proposal.message;
  const format = (value: number, digits: number) => value.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${proposal.message} (separazione ${format(proposal.separation, 2)}, soglia ${format(proposal.separationThreshold, 1)})`;
}

/** Testo delle quote d'area con la virgola decimale: "grip 70,2% · lucido 29,8%". */
export function describeFractions(fractions: readonly number[]): string {
  const percent = (value: number) => `${(value * 100).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  return `grip ${percent(fractions[0])} · lucido ${percent(fractions[1])}`;
}
