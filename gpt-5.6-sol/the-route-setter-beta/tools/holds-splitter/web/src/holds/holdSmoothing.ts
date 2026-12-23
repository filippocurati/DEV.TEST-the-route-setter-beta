/**
 * Levigatura della presa nel browser: porting esatto di <code>HoldSmoothing</code> in C#
 * (<code>src/HoldsSplitter.Core/Smoothing/HoldSmoothing.cs</code>). Stesse operazioni nello stesso ordine in doppia
 * precisione: con le stesse posizioni d'ingresso (quelle di <code>GET …/recon-mesh</code>, float32 in mm) il risultato
 * è identico al bit a quello del server (test di parità su <code>tests/shared/hold-smoothing-parity.json</code>).
 *
 * Uso tipico: <code>prepareHoldSmoothing</code> una volta per mesh (decine di ms), poi
 * <code>applyHoldSmoothing</code> a ogni movimento del potenziometro (decine–centinaia di ms per ~20k triangoli).
 * Nessuna dipendenza da three.js.
 */
import { pointsInStrokes, type BrushStroke } from './strokes';

export const HOLD_SMOOTHING_MAX_LEVEL = 100;
export const DEFAULT_EDGE_SENSITIVITY = 50;
export const FINE_RADIUS_MM = 2.0;
export const WIDE_RADIUS_MM = 6.0;
export const WIDE_THRESHOLD = 0.1875;
export const MIN_EDGE_GROUP = 12;
export const TIME_FACTOR = 0.8477 / (4 * Math.PI * Math.PI);
export const SOLVER_TOLERANCE = 1e-7;
export const MAX_SOLVER_ITERATIONS = 2000;
export const HOLD_SMOOTHING_NOTICE =
  'La levigatura rende la forma regolare, non necessariamente vera: controlla lo spostamento e confronta con la presa reale.';

const SCALE_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [1, 1.5],
  [25, 4.0],
  [50, 8.0],
  [75, 18.0],
  [100, 40.0],
];

/** Opzioni (come <code>HoldSmoothingOptions</code>). */
export interface HoldSmoothingOptions {
  level: number;
  edgeSensitivity?: number;
  strokes?: readonly BrushStroke[];
}

/** Misure (stessi nomi del JSON di <code>HoldSmoothingMetrics</code>). */
export interface HoldSmoothingMetrics {
  level: number;
  scaleMm: number;
  edgeSensitivity: number;
  edgeAngleDeg: number;
  vertices: number;
  freeVertices: number;
  edgeVertices: number;
  baseVertices: number;
  maskedVertices: number;
  rmsDisplacementMm: number;
  rmsDisplacementFreeMm: number;
  maxDisplacementMm: number;
  volumeBeforeMm3: number;
  volumeFilteredMm3: number;
  volumeAfterMm3: number;
  volumeChangePercent: number;
  solverIterations: number;
  notice: string;
}

export interface HoldSmoothingResult {
  /** Posizioni levigate (stesso ordine dei vertici d'ingresso, mm) o <code>null</code> se nulla si muove. */
  positions: Float32Array | null;
  metrics: HoldSmoothingMetrics;
}

/** Dati precalcolati di una mesh (come <code>HoldSmoothingContext</code>). */
export interface HoldSmoothingContext {
  vertexCount: number;
  welded: Int32Array;
  count: number;
  p: Float64Array;
  tri: Int32Array;
  rowStart: Int32Array;
  cols: Int32Array;
  weights: Float64Array;
  diag: Float64Array;
  mass: Float64Array;
  feature1: Float64Array;
  feature2: Float64Array;
  low: Uint8Array;
  fixedBelowZMm: number;
  volumeMm3: number;
}

/** Scala dei difetti tolti per un livello, mm (1 → 1,5; 25 → 4; 50 → 8; 75 → 18; 100 → 40; 0 → 0). */
export function smoothingScaleMm(level: number): number {
  if (level <= 0) return 0;
  if (level >= HOLD_SMOOTHING_MAX_LEVEL) return SCALE_ANCHORS[SCALE_ANCHORS.length - 1][1];
  for (let k = 1; k < SCALE_ANCHORS.length; k++) {
    const [l1, s1] = SCALE_ANCHORS[k];
    if (level <= l1) {
      const [l0, s0] = SCALE_ANCHORS[k - 1];
      return s0 + ((s1 - s0) * (level - l0)) / (l1 - l0);
    }
  }
  return SCALE_ANCHORS[SCALE_ANCHORS.length - 1][1];
}

/** Soglia della misura fine degli spigoli per una sensibilità 0–100. */
export function fineThreshold(sensitivity: number): number {
  return 0.22 - 0.0021 * sensitivity;
}

/** Angolo equivalente della sensibilità (solo informativo), gradi, a un decimale. */
export function edgeAngleDeg(sensitivity: number): number {
  return roundTo((Math.asin(Math.sqrt(fineThreshold(sensitivity) / 0.25)) * 180) / Math.PI, 1);
}

/** Decodifica le posizioni (float32) e i triangoli (uint32) base64 di <code>GET …/recon-mesh</code>. */
export function decodeReconMesh(response: { positionsF32: string; trianglesU32: string }): { positions: Float32Array; triangles: Uint32Array } {
  const positions = new Float32Array(decodeBase64(response.positionsF32).buffer);
  const triangles = new Uint32Array(decodeBase64(response.trianglesU32).buffer);
  return { positions, triangles };
}

function decodeBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Precalcola i dati della mesh (posizioni float32 in mm). */
export function prepareHoldSmoothing(positions: Float32Array, triangles: ArrayLike<number>, fixedBelowZMm: number): HoldSmoothingContext {
  const vertexCount = Math.floor(positions.length / 3);
  const triangleCount = Math.floor(triangles.length / 3);

  // Vertici fusi per posizione, numerati nell'ordine della prima comparsa.
  const welded = new Int32Array(vertexCount);
  const byPosition = new Map<string, number>();
  for (let v = 0; v < vertexCount; v++) {
    // String(-0) === "0": come in C#, dove -0f e 0f sono la stessa chiave.
    const key = `${positions[v * 3]},${positions[v * 3 + 1]},${positions[v * 3 + 2]}`;
    let id = byPosition.get(key);
    if (id === undefined) {
      id = byPosition.size;
      byPosition.set(key, id);
    }
    welded[v] = id;
  }

  const count = byPosition.size;
  const p = new Float64Array(count * 3);
  for (let v = 0; v < vertexCount; v++) {
    for (let c = 0; c < 3; c++) p[welded[v] * 3 + c] = positions[v * 3 + c];
  }

  const tri = new Int32Array(triangleCount * 3);
  for (let k = 0; k < tri.length; k++) tri[k] = welded[triangles[k]];

  // Vicini ordinati.
  const neighborSets: (number[] | undefined)[] = new Array(count);
  for (let t = 0; t < triangleCount; t++) {
    for (let k = 0; k < 3; k++) {
      const a = tri[t * 3 + k];
      const b = tri[t * 3 + ((k + 1) % 3)];
      if (a === b) continue;
      (neighborSets[a] ??= []).push(b);
      (neighborSets[b] ??= []).push(a);
    }
  }

  const rowStart = new Int32Array(count + 1);
  const colsList: number[] = [];
  for (let w = 0; w < count; w++) {
    rowStart[w] = colsList.length;
    const set = neighborSets[w];
    if (set) {
      const sorted = Array.from(new Set(set)).sort((x, y) => x - y);
      for (const value of sorted) colsList.push(value);
    }
  }
  rowStart[count] = colsList.length;
  const cols = Int32Array.from(colsList);
  const weights = new Float64Array(cols.length);
  const mass = new Float64Array(count);

  const normals = new Float64Array(triangleCount * 3);
  const areas = new Float64Array(triangleCount);
  const centroids = new Float64Array(triangleCount * 3);
  for (let t = 0; t < triangleCount; t++) {
    const a = tri[t * 3];
    const b = tri[t * 3 + 1];
    const c = tri[t * 3 + 2];
    const e1x = p[b * 3] - p[a * 3];
    const e1y = p[b * 3 + 1] - p[a * 3 + 1];
    const e1z = p[b * 3 + 2] - p[a * 3 + 2];
    const e2x = p[c * 3] - p[a * 3];
    const e2y = p[c * 3 + 1] - p[a * 3 + 1];
    const e2z = p[c * 3 + 2] - p[a * 3 + 2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
    const area = 0.5 * length;
    areas[t] = area;
    if (length > 0) {
      normals[t * 3] = nx / length;
      normals[t * 3 + 1] = ny / length;
      normals[t * 3 + 2] = nz / length;
    }
    for (let k = 0; k < 3; k++) centroids[t * 3 + k] = (p[a * 3 + k] + p[b * 3 + k] + p[c * 3 + k]) / 3;

    mass[a] += area / 3;
    mass[b] += area / 3;
    mass[c] += area / 3;

    for (let k = 0; k < 3; k++) {
      const o = tri[t * 3 + k];
      const i = tri[t * 3 + ((k + 1) % 3)];
      const j = tri[t * 3 + ((k + 2) % 3)];
      if (i === j || o === i || o === j) continue;
      const ux = p[i * 3] - p[o * 3];
      const uy = p[i * 3 + 1] - p[o * 3 + 1];
      const uz = p[i * 3 + 2] - p[o * 3 + 2];
      const vx = p[j * 3] - p[o * 3];
      const vy = p[j * 3 + 1] - p[o * 3 + 1];
      const vz = p[j * 3 + 2] - p[o * 3 + 2];
      const cx = uy * vz - uz * vy;
      const cy = uz * vx - ux * vz;
      const cz = ux * vy - uy * vx;
      const crossLength = Math.sqrt(cx * cx + cy * cy + cz * cz);
      if (!(crossLength > 1e-12)) continue;
      const half = 0.5 * ((ux * vx + uy * vy + uz * vz) / crossLength);
      weights[find(rowStart, cols, i, j)] += half;
      weights[find(rowStart, cols, j, i)] += half;
    }
  }

  const diag = new Float64Array(count);
  for (let w = 0; w < count; w++) {
    let sum = 0;
    for (let e = rowStart[w]; e < rowStart[w + 1]; e++) {
      if (weights[e] < 0) weights[e] = 0;
      sum += weights[e];
    }
    diag[w] = sum;
  }

  const low = new Uint8Array(count);
  for (let w = 0; w < count; w++) low[w] = p[w * 3 + 2] <= fixedBelowZMm ? 1 : 0;

  return {
    vertexCount,
    welded,
    count,
    p,
    tri,
    rowStart,
    cols,
    weights,
    diag,
    mass,
    low,
    feature1: featureness(p, low, normals, areas, centroids, triangleCount, FINE_RADIUS_MM, fixedBelowZMm),
    feature2: featureness(p, low, normals, areas, centroids, triangleCount, WIDE_RADIUS_MM, fixedBelowZMm),
    fixedBelowZMm,
    volumeMm3: volume(p, tri),
  };
}

/**
 * Vertici fermi perché spigoli o fori, per la sensibilità indicata, nell'ordine dei vertici d'ingresso (1 = fermo):
 * utile per mostrare all'utente cosa la protezione conserva.
 */
export function protectedEdgeVertices(context: HoldSmoothingContext, edgeSensitivity: number): Uint8Array {
  const edge = edgeVertices(context, edgeSensitivity);
  const result = new Uint8Array(context.vertexCount);
  for (let v = 0; v < context.vertexCount; v++) result[v] = edge[context.welded[v]];
  return result;
}

/** Vertici (fusi) fermi perché spigoli o fori. */
export function edgeVertices(context: HoldSmoothingContext, edgeSensitivity: number): Uint8Array {
  const count = context.count;
  const fine = fineThreshold(edgeSensitivity);
  const edge = new Uint8Array(count);
  for (let w = 0; w < count; w++) {
    edge[w] = !context.low[w] && (context.feature1[w] > fine || context.feature2[w] > WIDE_THRESHOLD) ? 1 : 0;
  }
  const seen = new Uint8Array(count);
  const queue: number[] = [];
  for (let w = 0; w < count; w++) {
    if (!edge[w] || seen[w]) continue;
    queue.length = 0;
    queue.push(w);
    seen[w] = 1;
    for (let head = 0; head < queue.length; head++) {
      const v = queue[head];
      for (let e = context.rowStart[v]; e < context.rowStart[v + 1]; e++) {
        const n = context.cols[e];
        if (edge[n] && !seen[n]) {
          seen[n] = 1;
          queue.push(n);
        }
      }
    }
    if (queue.length < MIN_EDGE_GROUP) for (const v of queue) edge[v] = 0;
  }
  return edge;
}

/** Applica la levigatura. */
export function applyHoldSmoothing(context: HoldSmoothingContext, options: HoldSmoothingOptions): HoldSmoothingResult {
  const level = options.level;
  const sensitivity = options.edgeSensitivity ?? DEFAULT_EDGE_SENSITIVITY;
  if (!Number.isInteger(level) || level < 0 || level > HOLD_SMOOTHING_MAX_LEVEL) {
    throw new RangeError(`Il livello della levigatura va da 0 a ${HOLD_SMOOTHING_MAX_LEVEL}.`);
  }
  if (!Number.isInteger(sensitivity) || sensitivity < 0 || sensitivity > 100) {
    throw new RangeError('La sensibilità degli spigoli va da 0 a 100.');
  }

  const count = context.count;
  const p = context.p;
  const scale = smoothingScaleMm(level);
  const edge = edgeVertices(context, sensitivity);

  const strokes = options.strokes ?? [];
  const masked = new Uint8Array(count);
  if (strokes.length > 0) {
    const onlyHere = strokes.some((stroke) => stroke.kind === 'leviga');
    const inSmooth = onlyHere ? pointsInStrokes(p, strokes, 'leviga') : null;
    const inProtect = pointsInStrokes(p, strokes, 'proteggi');
    for (let w = 0; w < count; w++) masked[w] = inProtect[w] || (inSmooth !== null && !inSmooth[w]) ? 1 : 0;
  }

  const free = new Int32Array(count);
  const freeList: number[] = [];
  let edgeCount = 0;
  let baseCount = 0;
  let maskedCount = 0;
  for (let w = 0; w < count; w++) {
    free[w] = -1;
    if (context.low[w]) baseCount++;
    else if (edge[w]) edgeCount++;
    else if (masked[w]) maskedCount++;
    else if (context.mass[w] > 0 && context.rowStart[w + 1] > context.rowStart[w]) {
      free[w] = freeList.length;
      freeList.push(w);
    }
  }

  const vol = context.volumeMm3;
  const metrics = (x: Float64Array | null, filteredVolume: number, finalVolume: number, iterations: number): HoldSmoothingMetrics => {
    let sum = 0;
    let sumFree = 0;
    let max = 0;
    if (x) {
      for (let w = 0; w < count; w++) {
        const dx = x[w * 3] - p[w * 3];
        const dy = x[w * 3 + 1] - p[w * 3 + 1];
        const dz = x[w * 3 + 2] - p[w * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        sum += d2;
        if (free[w] >= 0) sumFree += d2;
        if (d2 > max) max = d2;
      }
    }
    return {
      level,
      scaleMm: roundTo(scale, 3),
      edgeSensitivity: sensitivity,
      edgeAngleDeg: edgeAngleDeg(sensitivity),
      vertices: count,
      freeVertices: freeList.length,
      edgeVertices: edgeCount,
      baseVertices: baseCount,
      maskedVertices: maskedCount,
      rmsDisplacementMm: roundTo(count > 0 ? Math.sqrt(sum / count) : 0, 5),
      rmsDisplacementFreeMm: roundTo(freeList.length > 0 ? Math.sqrt(sumFree / freeList.length) : 0, 5),
      maxDisplacementMm: roundTo(Math.sqrt(max), 5),
      volumeBeforeMm3: roundTo(vol, 3),
      volumeFilteredMm3: roundTo(filteredVolume, 3),
      volumeAfterMm3: roundTo(finalVolume, 3),
      volumeChangePercent: roundTo(vol !== 0 ? ((finalVolume - vol) / vol) * 100 : 0, 4),
      solverIterations: iterations,
      notice: HOLD_SMOOTHING_NOTICE,
    };
  };

  if (level === 0 || freeList.length === 0) return { positions: null, metrics: metrics(null, vol, vol, 0) };

  const t = TIME_FACTOR * scale * scale;
  const n = freeList.length;

  const aStart = new Int32Array(n + 1);
  const aCols: number[] = [];
  const aValues: number[] = [];
  const aDiag = new Float64Array(n);
  const fixedRhs = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const w = freeList[i];
    aStart[i] = aCols.length;
    aDiag[i] = context.mass[w] + t * context.diag[w];
    let bx = 0;
    let by = 0;
    let bz = 0;
    for (let e = context.rowStart[w]; e < context.rowStart[w + 1]; e++) {
      const j = context.cols[e];
      const value = t * context.weights[e];
      if (free[j] >= 0) {
        aCols.push(free[j]);
        aValues.push(-value);
      } else {
        bx += value * p[j * 3];
        by += value * p[j * 3 + 1];
        bz += value * p[j * 3 + 2];
      }
    }
    fixedRhs[i * 3] = bx;
    fixedRhs[i * 3 + 1] = by;
    fixedRhs[i * 3 + 2] = bz;
  }
  aStart[n] = aCols.length;
  const system = new SparseSystem(aStart, Int32Array.from(aCols), Float64Array.from(aValues), aDiag);
  let iterations = 0;

  const y0 = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const w = freeList[i];
    y0[i * 3] = p[w * 3];
    y0[i * 3 + 1] = p[w * 3 + 1];
    y0[i * 3 + 2] = p[w * 3 + 2];
  }

  const step = (y: Float64Array): Float64Array => {
    const rhs = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const m = context.mass[freeList[i]];
      rhs[i * 3] = m * y[i * 3] + fixedRhs[i * 3];
      rhs[i * 3 + 1] = m * y[i * 3 + 1] + fixedRhs[i * 3 + 1];
      rhs[i * 3 + 2] = m * y[i * 3 + 2] + fixedRhs[i * 3 + 2];
    }
    const x = Float64Array.from(y);
    iterations += system.solve(rhs, x, 3);
    return x;
  };

  const y1 = step(y0);
  const y2 = step(y1);
  const y3 = step(y2);
  const y4 = step(y3);
  const x = Float64Array.from(p);
  for (let i = 0; i < n; i++) {
    const w = freeList[i];
    for (let c = 0; c < 3; c++) x[w * 3 + c] = 2 * y2[i * 3 + c] - y4[i * 3 + c];
  }

  const filtered = volume(x, context.tri);

  const weightRhs = new Float64Array(n);
  for (let i = 0; i < n; i++) weightRhs[i] = context.mass[freeList[i]];
  const weight = new Float64Array(n);
  iterations += system.solve(weightRhs, weight, 1);

  const gradient = new Float64Array(count * 3);
  const tri = context.tri;
  for (let pass = 0; pass < 2; pass++) {
    gradient.fill(0);
    for (let f = 0; f < tri.length / 3; f++) {
      const a = tri[f * 3];
      const b = tri[f * 3 + 1];
      const c = tri[f * 3 + 2];
      addCross(gradient, a, x, b, c);
      addCross(gradient, b, x, c, a);
      addCross(gradient, c, x, a, b);
    }
    const current = volume(x, tri);
    let denominator = 0;
    for (let i = 0; i < n; i++) {
      const w = freeList[i];
      const gx = gradient[w * 3] / 6;
      const gy = gradient[w * 3 + 1] / 6;
      const gz = gradient[w * 3 + 2] / 6;
      denominator += weight[i] * Math.sqrt(gx * gx + gy * gy + gz * gz);
    }
    if (!(denominator > 0)) break;
    const delta = (vol - current) / denominator;
    for (let i = 0; i < n; i++) {
      const w = freeList[i];
      const gx = gradient[w * 3] / 6;
      const gy = gradient[w * 3 + 1] / 6;
      const gz = gradient[w * 3 + 2] / 6;
      const length = Math.sqrt(gx * gx + gy * gy + gz * gz);
      if (length > 0) {
        const s = (delta * weight[i]) / length;
        x[w * 3] += s * gx;
        x[w * 3 + 1] += s * gy;
        x[w * 3 + 2] += s * gz;
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const w = freeList[i];
    if (x[w * 3 + 2] < 0) x[w * 3 + 2] = 0;
  }

  const final = volume(x, tri);
  const result = new Float32Array(context.vertexCount * 3);
  for (let v = 0; v < context.vertexCount; v++) {
    const w = context.welded[v];
    result[v * 3] = x[w * 3];
    result[v * 3 + 1] = x[w * 3 + 1];
    result[v * 3 + 2] = x[w * 3 + 2];
  }
  return { positions: result, metrics: metrics(x, filtered, final, iterations) };
}

/** Comodità: prepara e applica. */
export function smoothHold(positions: Float32Array, triangles: ArrayLike<number>, fixedBelowZMm: number, options: HoldSmoothingOptions): HoldSmoothingResult {
  return applyHoldSmoothing(prepareHoldSmoothing(positions, triangles, fixedBelowZMm), options);
}

/** Volume con segno (stesso ordine di C#). */
export function volume(x: ArrayLike<number>, tri: ArrayLike<number>): number {
  let sum = 0;
  const triangleCount = Math.floor(tri.length / 3);
  for (let f = 0; f < triangleCount; f++) {
    const a = tri[f * 3] * 3;
    const b = tri[f * 3 + 1] * 3;
    const c = tri[f * 3 + 2] * 3;
    const cx = x[b + 1] * x[c + 2] - x[b + 2] * x[c + 1];
    const cy = x[b + 2] * x[c] - x[b] * x[c + 2];
    const cz = x[b] * x[c + 1] - x[b + 1] * x[c];
    sum += x[a] * cx + x[a + 1] * cy + x[a + 2] * cz;
  }
  return sum / 6;
}

function addCross(gradient: Float64Array, target: number, x: Float64Array, b: number, c: number): void {
  const bx = x[b * 3];
  const by = x[b * 3 + 1];
  const bz = x[b * 3 + 2];
  const cx = x[c * 3];
  const cy = x[c * 3 + 1];
  const cz = x[c * 3 + 2];
  gradient[target * 3] += by * cz - bz * cy;
  gradient[target * 3 + 1] += bz * cx - bx * cz;
  gradient[target * 3 + 2] += bx * cy - by * cx;
}

function find(rowStart: Int32Array, cols: Int32Array, row: number, column: number): number {
  let lo = rowStart[row];
  let hi = rowStart[row + 1] - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const value = cols[mid];
    if (value === column) return mid;
    if (value < column) lo = mid + 1;
    else hi = mid - 1;
  }
  throw new Error("Lato non trovato nell'adiacenza.");
}

const gridKey = (x: number, y: number, z: number) => ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024);

function featureness(
  p: Float64Array,
  low: Uint8Array,
  normals: Float64Array,
  areas: Float64Array,
  centroids: Float64Array,
  triangleCount: number,
  radius: number,
  fixedBelowZMm: number,
): Float64Array {
  const count = p.length / 3;
  const grid = new Map<number, number[]>();
  for (let t = 0; t < triangleCount; t++) {
    if (!(areas[t] > 0) || !(centroids[t * 3 + 2] > fixedBelowZMm)) continue;
    const key = gridKey(Math.floor(centroids[t * 3] / radius), Math.floor(centroids[t * 3 + 1] / radius), Math.floor(centroids[t * 3 + 2] / radius));
    let list = grid.get(key);
    if (!list) grid.set(key, (list = []));
    list.push(t);
  }

  const r2 = radius * radius;
  const result = new Float64Array(count);
  for (let w = 0; w < count; w++) {
    if (low[w]) continue;
    const px = p[w * 3];
    const py = p[w * 3 + 1];
    const pz = p[w * 3 + 2];
    const gx = Math.floor(px / radius);
    const gy = Math.floor(py / radius);
    const gz = Math.floor(pz / radius);
    let s = 0;
    let t00 = 0;
    let t01 = 0;
    let t02 = 0;
    let t11 = 0;
    let t12 = 0;
    let t22 = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const list = grid.get(gridKey(gx + dx, gy + dy, gz + dz));
          if (!list) continue;
          for (const f of list) {
            const ex = centroids[f * 3] - px;
            const ey = centroids[f * 3 + 1] - py;
            const ez = centroids[f * 3 + 2] - pz;
            if (ex * ex + ey * ey + ez * ez > r2) continue;
            const a = areas[f];
            const nx = normals[f * 3];
            const ny = normals[f * 3 + 1];
            const nz = normals[f * 3 + 2];
            s += a;
            const ax = a * nx;
            t00 += ax * nx;
            t01 += ax * ny;
            t02 += ax * nz;
            const ay = a * ny;
            t11 += ay * ny;
            t12 += ay * nz;
            t22 += a * nz * nz;
          }
        }
      }
    }
    if (s > 0) {
      t00 /= s;
      t01 /= s;
      t02 /= s;
      t11 /= s;
      t12 /= s;
      t22 /= s;
      result[w] = t00 * t11 - t01 * t01 + t00 * t22 - t02 * t02 + t11 * t22 - t12 * t12;
    }
  }
  return result;
}

class SparseSystem {
  constructor(
    private readonly start: Int32Array,
    private readonly cols: Int32Array,
    private readonly values: Float64Array,
    private readonly diag: Float64Array,
  ) {}

  solve(b: Float64Array, x: Float64Array, k: number): number {
    const n = this.diag.length;
    const diag = this.diag;
    const r = new Float64Array(n * k);
    const z = new Float64Array(n * k);
    const d = new Float64Array(n * k);
    const q = new Float64Array(n * k);
    const rz = new Float64Array(k);
    const limit = new Float64Array(k);
    const active = new Uint8Array(k);
    this.multiply(x, q, k);
    for (let i = 0; i < n * k; i++) r[i] = b[i] - q[i];

    let anyActive = false;
    for (let c = 0; c < k; c++) {
      let bb = 0;
      let rr = 0;
      let dot = 0;
      for (let i = 0; i < n; i++) {
        const index = i * k + c;
        bb += b[index] * b[index];
        rr += r[index] * r[index];
        z[index] = r[index] / diag[i];
        d[index] = z[index];
        dot += r[index] * z[index];
      }
      limit[c] = SOLVER_TOLERANCE * SOLVER_TOLERANCE * bb;
      rz[c] = dot;
      active[c] = rr > limit[c] ? 1 : 0;
      anyActive ||= active[c] === 1;
    }

    let iterations = 0;
    while (anyActive && iterations < MAX_SOLVER_ITERATIONS) {
      iterations++;
      this.multiply(d, q, k);
      anyActive = false;
      for (let c = 0; c < k; c++) {
        if (!active[c]) continue;
        let dq = 0;
        for (let i = 0; i < n; i++) dq += d[i * k + c] * q[i * k + c];
        if (!(dq > 0)) {
          active[c] = 0;
          continue;
        }
        const alpha = rz[c] / dq;
        let rr = 0;
        let dot = 0;
        for (let i = 0; i < n; i++) {
          const index = i * k + c;
          x[index] += alpha * d[index];
          r[index] -= alpha * q[index];
          rr += r[index] * r[index];
          z[index] = r[index] / diag[i];
          dot += r[index] * z[index];
        }
        if (!(rr > limit[c])) {
          active[c] = 0;
          continue;
        }
        const beta = dot / rz[c];
        rz[c] = dot;
        for (let i = 0; i < n; i++) {
          const index = i * k + c;
          d[index] = z[index] + beta * d[index];
        }
        anyActive = true;
      }
    }
    return iterations;
  }

  private multiply(v: Float64Array, result: Float64Array, k: number): void {
    const n = this.diag.length;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < k; c++) {
        let sum = this.diag[i] * v[i * k + c];
        for (let e = this.start[i]; e < this.start[i + 1]; e++) sum += this.values[e] * v[this.cols[e] * k + c];
        result[i * k + c] = sum;
      }
    }
  }
}

/** Arrotondamento a <code>digits</code> decimali con metà al pari (come <code>Math.Round</code> di .NET), per le misure. */
function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  const scaled = value * factor;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  let rounded: number;
  if (diff > 0.5) rounded = floor + 1;
  else if (diff < 0.5) rounded = floor;
  else rounded = floor % 2 === 0 ? floor : floor + 1;
  return rounded / factor;
}
