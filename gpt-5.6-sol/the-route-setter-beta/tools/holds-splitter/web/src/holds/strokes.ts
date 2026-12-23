/**
 * Tratti di pennello sul modello 3D della presa (gomma e area della levigatura della presa): logica pura, senza
 * three.js. Un tratto è una spezzata di centri in mm nel riferimento della presa con un raggio; il suo volume è l'unione
 * delle capsule tra centri consecutivi (una sfera se il punto è uno solo). Stessa regola di
 * <code>BrushStrokes</code> in C# e di <code>worker/holds_worker/eraser.py</code>.
 *
 * Le posizioni di <code>view.glb</code> sono in metri: moltiplicale per 1000 (oppure usa le posizioni esatte di
 * <code>GET …/recon-mesh</code>, già in mm).
 */

/** Tratto salvato (id assegnato dal server: <code>g&lt;n&gt;</code> gomma, <code>m&lt;n&gt;</code> area della levigatura). */
export interface BrushStroke {
  id?: string;
  /** Solo area della levigatura: <code>leviga</code> (solo qui) o <code>proteggi</code> (non qui). */
  kind?: 'leviga' | 'proteggi' | null;
  radiusMm: number;
  points: number[][];
}

/** Limiti della gomma (uguali a <code>BrushStrokes.EraserLimits</code>). */
export const ERASER_LIMITS = { minRadiusMm: 0.3, maxRadiusMm: 30, maxStrokes: 300, maxPointsPerStroke: 2000, maxTotalPoints: 20000 } as const;

/** Limiti dell'area della levigatura (uguali a <code>BrushStrokes.SmoothingMaskLimits</code>). */
export const SMOOTHING_MASK_LIMITS = { minRadiusMm: 0.5, maxRadiusMm: 40, maxStrokes: 200, maxPointsPerStroke: 2000, maxTotalPoints: 20000 } as const;

/** Quadrato della distanza del punto dal segmento a–b (stesse operazioni di C#). */
export function segmentDistanceSquared(a: ArrayLike<number>, b: ArrayLike<number>, x: number, y: number, z: number): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const apx = x - a[0];
  const apy = y - a[1];
  const apz = z - a[2];
  const length2 = abx * abx + aby * aby + abz * abz;
  let s = length2 > 0 ? (apx * abx + apy * aby + apz * abz) / length2 : 0;
  if (s < 0) s = 0;
  else if (s > 1) s = 1;
  const dx = apx - s * abx;
  const dy = apy - s * aby;
  const dz = apz - s * abz;
  return dx * dx + dy * dy + dz * dz;
}

/** Vero se il punto è nel volume del tratto. */
export function strokeContains(stroke: BrushStroke, x: number, y: number, z: number): boolean {
  const r2 = stroke.radiusMm * stroke.radiusMm;
  const points = stroke.points;
  if (points.length === 1) {
    const p = points[0];
    const dx = x - p[0];
    const dy = y - p[1];
    const dz = z - p[2];
    return dx * dx + dy * dy + dz * dz <= r2;
  }
  for (let k = 0; k + 1 < points.length; k++) {
    if (segmentDistanceSquared(points[k], points[k + 1], x, y, z) <= r2) return true;
  }
  return false;
}

const CELL = 4;
const cellKey = (x: number, y: number, z: number) => ((x + 4096) * 8192 + (y + 4096)) * 8192 + (z + 4096);

/**
 * Per ogni punto (terne consecutive, mm) 1 se è nel volume di almeno un tratto (solo i tratti del tipo indicato, se
 * dato). Griglia dei punti di 4 mm: costo proporzionale ai punti vicini ai tratti.
 */
export function pointsInStrokes(points: ArrayLike<number>, strokes: readonly BrushStroke[], kind?: 'leviga' | 'proteggi'): Uint8Array {
  const count = Math.floor(points.length / 3);
  const result = new Uint8Array(count);
  const selected = strokes.filter((stroke) => kind === undefined || stroke.kind === kind);
  if (count === 0 || selected.length === 0) return result;
  const grid = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const key = cellKey(Math.floor(points[i * 3] / CELL), Math.floor(points[i * 3 + 1] / CELL), Math.floor(points[i * 3 + 2] / CELL));
    let list = grid.get(key);
    if (!list) grid.set(key, (list = []));
    list.push(i);
  }
  for (const stroke of selected) {
    const r = stroke.radiusMm;
    const n = stroke.points.length;
    const segments = Math.max(1, n - 1);
    for (let k = 0; k < segments; k++) {
      const a = stroke.points[k];
      const b = stroke.points[Math.min(k + 1, n - 1)];
      const x0 = Math.floor((Math.min(a[0], b[0]) - r) / CELL);
      const y0 = Math.floor((Math.min(a[1], b[1]) - r) / CELL);
      const z0 = Math.floor((Math.min(a[2], b[2]) - r) / CELL);
      const x1 = Math.floor((Math.max(a[0], b[0]) + r) / CELL);
      const y1 = Math.floor((Math.max(a[1], b[1]) + r) / CELL);
      const z1 = Math.floor((Math.max(a[2], b[2]) + r) / CELL);
      for (let cz = z0; cz <= z1; cz++) {
        for (let cy = y0; cy <= y1; cy++) {
          for (let cx = x0; cx <= x1; cx++) {
            const list = grid.get(cellKey(cx, cy, cz));
            if (!list) continue;
            for (const i of list) {
              if (!result[i] && segmentDistanceSquared(a, b, points[i * 3], points[i * 3 + 1], points[i * 3 + 2]) <= r * r) result[i] = 1;
            }
          }
        }
      }
    }
  }
  return result;
}

/**
 * Triangoli tolti dall'anteprima della gomma: 1 se almeno un vertice o il baricentro è nel volume dei tratti. È la
 * regola che il worker applica ai triangoli di <code>raw.ply</code>, qui applicata alla mesh mostrata (posizioni in mm,
 * indici dei triangoli come <code>view.glb</code>).
 */
export function trianglesInStrokes(positions: ArrayLike<number>, index: ArrayLike<number>, strokes: readonly BrushStroke[]): Uint8Array {
  const vertexCount = Math.floor(positions.length / 3);
  const triangleCount = Math.floor(index.length / 3);
  const points = new Float64Array((vertexCount + triangleCount) * 3);
  for (let i = 0; i < vertexCount * 3; i++) points[i] = positions[i];
  for (let t = 0; t < triangleCount; t++) {
    for (let c = 0; c < 3; c++) {
      const a = positions[index[t * 3] * 3 + c];
      const b = positions[index[t * 3 + 1] * 3 + c];
      const d = positions[index[t * 3 + 2] * 3 + c];
      points[(vertexCount + t) * 3 + c] = (a + b + d) / 3;
    }
  }
  const inside = pointsInStrokes(points, strokes);
  const result = new Uint8Array(triangleCount);
  for (let t = 0; t < triangleCount; t++) {
    result[t] = inside[vertexCount + t] || inside[index[t * 3]] || inside[index[t * 3 + 1]] || inside[index[t * 3 + 2]] ? 1 : 0;
  }
  return result;
}

/** Quota sotto la quale un vertice della mesh mostrata è considerato della base (Z = 0 nella ricostruzione), mm. */
const BASE_Z_MM = 1e-3;

/**
 * Anteprima della gomma più vicina al risultato di "Rigenera la presa": oltre ai triangoli di
 * <code>trianglesInStrokes</code> toglie i triangoli della base (tutti i vertici a Z = 0) il cui baricentro sta, in
 * pianta, sotto un tratto o entro <code>reachMm</code> da un vertice tolto, e non ha superficie rimasta sopra di sé (né
 * un vertice rimasto entro <code>dataToleranceMm</code> in pianta). È l'approssimazione, sulla mesh mostrata, della regola del worker che
 * restringe l'impronta della base (che lavora sui punti della scansione, più fitti): sui triangoli grandi della base
 * decide il baricentro, quindi il bordo dell'impronta nell'anteprima è più grossolano di quello vero.
 */
export function eraserPreviewTriangles(
  positions: ArrayLike<number>,
  index: ArrayLike<number>,
  strokes: readonly BrushStroke[],
  reachMm = 2.0,
  dataToleranceMm = 1.5,
): Uint8Array {
  const removed = trianglesInStrokes(positions, index, strokes);
  const triangleCount = removed.length;
  const vertexCount = Math.floor(positions.length / 3);
  const isBase = (t: number) =>
    positions[index[t * 3] * 3 + 2] <= BASE_Z_MM && positions[index[t * 3 + 1] * 3 + 2] <= BASE_Z_MM && positions[index[t * 3 + 2] * 3 + 2] <= BASE_Z_MM;
  // Vertici tolti e vertici della superficie rimasta (non base), in pianta.
  const removedVertex = new Uint8Array(vertexCount);
  const keptVertex = new Uint8Array(vertexCount);
  for (let t = 0; t < triangleCount; t++) {
    const base = isBase(t);
    for (let k = 0; k < 3; k++) {
      const v = index[t * 3 + k];
      if (removed[t]) removedVertex[v] = 1;
      else if (!base && positions[v * 3 + 2] > BASE_Z_MM) keptVertex[v] = 1;
    }
  }
  for (let v = 0; v < vertexCount; v++) if (keptVertex[v]) removedVertex[v] = 0;
  const cell = Math.max(reachMm, dataToleranceMm);
  const key = (x: number, y: number) => (Math.floor(x / cell) + 4096) * 8192 + (Math.floor(y / cell) + 4096);
  const buildGrid = (mask: Uint8Array) => {
    const grid = new Map<number, number[]>();
    for (let v = 0; v < vertexCount; v++) {
      if (!mask[v]) continue;
      const k = key(positions[v * 3], positions[v * 3 + 1]);
      let list = grid.get(k);
      if (!list) grid.set(k, (list = []));
      list.push(v);
    }
    return grid;
  };
  const removedGrid = buildGrid(removedVertex);
  const keptGrid = buildGrid(keptVertex);
  // Triangoli rimasti fuori dalla base, per sapere se sopra un punto in pianta c'è ancora superficie.
  const coverCell = 4;
  const coverKey = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
  const cover = new Map<number, number[]>();
  for (let t = 0; t < triangleCount; t++) {
    if (removed[t] || isBase(t)) continue;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < 3; k++) {
      const v = index[t * 3 + k];
      x0 = Math.min(x0, positions[v * 3]);
      x1 = Math.max(x1, positions[v * 3]);
      y0 = Math.min(y0, positions[v * 3 + 1]);
      y1 = Math.max(y1, positions[v * 3 + 1]);
    }
    for (let i = Math.floor(x0 / coverCell); i <= Math.floor(x1 / coverCell); i++) {
      for (let j = Math.floor(y0 / coverCell); j <= Math.floor(y1 / coverCell); j++) {
        const k = coverKey(i, j);
        let list = cover.get(k);
        if (!list) cover.set(k, (list = []));
        list.push(t);
      }
    }
  }
  const covered = (x: number, y: number) => {
    const list = cover.get(coverKey(Math.floor(x / coverCell), Math.floor(y / coverCell)));
    if (!list) return false;
    for (const t of list) {
      const a = index[t * 3];
      const b = index[t * 3 + 1];
      const c = index[t * 3 + 2];
      const ax = positions[a * 3];
      const ay = positions[a * 3 + 1];
      const bx = positions[b * 3];
      const by = positions[b * 3 + 1];
      const cx = positions[c * 3];
      const cy = positions[c * 3 + 1];
      const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by);
      const d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy);
      const d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
      const negative = d1 < 0 || d2 < 0 || d3 < 0;
      const positive = d1 > 0 || d2 > 0 || d3 > 0;
      if (!(negative && positive)) return true;
    }
    return false;
  };
  const near = (grid: Map<number, number[]>, x: number, y: number, distance: number) => {
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = grid.get((gx + dx + 4096) * 8192 + (gy + dy + 4096));
        if (!list) continue;
        for (const v of list) {
          const ex = positions[v * 3] - x;
          const ey = positions[v * 3 + 1] - y;
          if (ex * ex + ey * ey <= distance * distance) return true;
        }
      }
    }
    return false;
  };
  const planStrokes = strokes.map((stroke) => ({ ...stroke, points: stroke.points.map((p) => [p[0], p[1], 0]) }));
  const result = Uint8Array.from(removed);
  for (let t = 0; t < triangleCount; t++) {
    if (result[t] || !isBase(t)) continue;
    let x = 0;
    let y = 0;
    for (let k = 0; k < 3; k++) {
      x += positions[index[t * 3 + k] * 3];
      y += positions[index[t * 3 + k] * 3 + 1];
    }
    x /= 3;
    y /= 3;
    const under = planStrokes.some((stroke) => strokeContains(stroke, x, y, 0)) || near(removedGrid, x, y, reachMm);
    if (under && !covered(x, y) && !near(keptGrid, x, y, dataToleranceMm)) result[t] = 1;
  }
  return result;
}

/** Indice di triangoli senza quelli tolti (per mostrare l'anteprima della gomma con la stessa geometria). */
export function filterIndex(index: ArrayLike<number>, removed: ArrayLike<number>): Uint32Array {
  let kept = 0;
  for (let t = 0; t < removed.length; t++) if (!removed[t]) kept++;
  const result = new Uint32Array(kept * 3);
  let k = 0;
  for (let t = 0; t < removed.length; t++) {
    if (removed[t]) continue;
    result[k++] = index[t * 3];
    result[k++] = index[t * 3 + 1];
    result[k++] = index[t * 3 + 2];
  }
  return result;
}
