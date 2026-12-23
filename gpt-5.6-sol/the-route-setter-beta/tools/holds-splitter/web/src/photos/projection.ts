/**
 * Proiezione dei vertici della presa sulla foto (formula esatta del README, "Foto e riporti dalla foto") e anteprima
 * dei triangoli sotto un contorno, calcolata nel browser prima di inviare il riporto. Logica pura.
 *
 * Da vertice di view.glb (metri) a pixel: h = 1000·v; X = h.x + ox; Y = h.y + oy; Z = h.z + S(X, Y); c = R·[X,Y,Z] + t;
 * x' = c.x / c.z, y' = c.y / c.z; r² = x'² + y'²; d = 1 + k1·r² + k2·r⁴; u = fx·x'·d + cx; v = fy·y'·d + cy.
 */
import type { HoldPhotoProjection } from '../api/types';
import { pointInPolygon } from './geometry';

/** Soglia predefinita del coseno tra normale e direzione della fotocamera (come il worker: 0,26). */
export const DEFAULT_MIN_COS = 0.26;

/** Punto della presa nel riferimento del pannello (mm) da un vertice di view.glb (metri). */
export function viewToPanelMm(projection: Pick<HoldPhotoProjection, 'originMm' | 'surface'>, x: number, y: number, z: number): [number, number, number] {
  const [ox, oy] = projection.originMm;
  const s = projection.surface;
  const X = x * 1000 + ox;
  const Y = y * 1000 + oy;
  const S = s[0] + s[1] * X + s[2] * Y + s[3] * X * X + s[4] * X * Y + s[5] * Y * Y;
  return [X, Y, z * 1000 + S];
}

/** Pixel della foto (u, v) e profondità (c.z, mm) di un punto del pannello; null se dietro la fotocamera. */
export function projectPanelPoint(projection: Pick<HoldPhotoProjection, 'camera'>, P: readonly number[]): { u: number; v: number; depth: number } | null {
  const camera = projection.camera;
  const R = camera.rotation;
  const t = camera.translation;
  const cx = R[0][0] * P[0] + R[0][1] * P[1] + R[0][2] * P[2] + t[0];
  const cy = R[1][0] * P[0] + R[1][1] * P[1] + R[1][2] * P[2] + t[1];
  const cz = R[2][0] * P[0] + R[2][1] * P[1] + R[2][2] * P[2] + t[2];
  if (!(cz > 1e-6)) return null;
  const xp = cx / cz;
  const yp = cy / cz;
  const r2 = xp * xp + yp * yp;
  const d = 1 + camera.k1 * r2 + camera.k2 * r2 * r2;
  return { u: camera.fx * xp * d + camera.cx, v: camera.fy * yp * d + camera.cy, depth: cz };
}

/** Pixel della foto di un vertice di view.glb (metri); null se dietro la fotocamera. */
export function projectViewVertex(projection: HoldPhotoProjection, x: number, y: number, z: number): { u: number; v: number; depth: number } | null {
  return projectPanelPoint(projection, viewToPanelMm(projection, x, y, z));
}

/** Opzioni dell'anteprima dei triangoli sotto il contorno. */
export interface ContourSelectionOptions {
  /** Coseno minimo tra normale del triangolo e direzione verso la fotocamera (radenti esclusi). */
  minCos?: number;
  /** Lato lungo del buffer di profondità in celle. */
  depthResolution?: number;
  /** Tolleranza relativa della profondità per la visibilità. */
  depthTolerance?: number;
}

/** Esito dell'anteprima. */
export interface ContourSelection {
  /** 1 per i triangoli scelti. */
  selected: Uint8Array;
  count: number;
  /** Triangoli con il baricentro nel contorno ma nascosti da altre parti della presa. */
  hidden: number;
  /** Triangoli con il baricentro nel contorno ma visti di taglio (coseno sotto la soglia). */
  grazing: number;
}

/**
 * Triangoli di view.glb (posizioni in metri, indici) visibili sulla foto con il baricentro dentro il contorno (pixel
 * della foto): rivolti alla fotocamera oltre la soglia del coseno e non nascosti da altri triangoli della presa
 * (buffer di profondità sul rettangolo del contorno). È un'anteprima: la scelta vera la fa il server, che considera
 * anche le altre prese del pannello.
 */
export function trianglesUnderContour(
  positionsM: ArrayLike<number>,
  index: ArrayLike<number>,
  projection: HoldPhotoProjection,
  contourPx: readonly (readonly number[])[],
  options: ContourSelectionOptions = {},
): ContourSelection {
  const minCos = options.minCos ?? DEFAULT_MIN_COS;
  const resolution = options.depthResolution ?? 512;
  const tolerance = options.depthTolerance ?? 0.004;
  const vertexCount = Math.floor(positionsM.length / 3);
  const triangleCount = Math.floor(index.length / 3);
  const selected = new Uint8Array(triangleCount);
  if (contourPx.length < 3 || triangleCount === 0) return { selected, count: 0, hidden: 0, grazing: 0 };

  // Vertici nel pannello e sulla foto.
  const panel = new Float64Array(vertexCount * 3);
  const pixel = new Float64Array(vertexCount * 3);
  for (let v = 0; v < vertexCount; v++) {
    const P = viewToPanelMm(projection, positionsM[v * 3], positionsM[v * 3 + 1], positionsM[v * 3 + 2]);
    panel.set(P, v * 3);
    const q = projectPanelPoint(projection, P);
    pixel[v * 3] = q ? q.u : Number.NaN;
    pixel[v * 3 + 1] = q ? q.v : Number.NaN;
    pixel[v * 3 + 2] = q ? q.depth : Number.NaN;
  }

  // Coseno di vista di ogni triangolo (normale nel pannello verso il centro della fotocamera).
  const center = projection.camera.centerMm;
  const cosines = new Float64Array(triangleCount);
  for (let t = 0; t < triangleCount; t++) {
    const a = index[t * 3] * 3;
    const b = index[t * 3 + 1] * 3;
    const c = index[t * 3 + 2] * 3;
    const e1 = [panel[b] - panel[a], panel[b + 1] - panel[a + 1], panel[b + 2] - panel[a + 2]];
    const e2 = [panel[c] - panel[a], panel[c + 1] - panel[a + 1], panel[c + 2] - panel[a + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const g = [(panel[a] + panel[b] + panel[c]) / 3, (panel[a + 1] + panel[b + 1] + panel[c + 1]) / 3, (panel[a + 2] + panel[b + 2] + panel[c + 2]) / 3];
    const d = [center[0] - g[0], center[1] - g[1], center[2] - g[2]];
    const nl = Math.hypot(n[0], n[1], n[2]);
    const dl = Math.hypot(d[0], d[1], d[2]);
    cosines[t] = nl > 0 && dl > 0 ? (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / (nl * dl) : -1;
  }

  // Buffer di profondità sul rettangolo del contorno (con un margine), solo triangoli rivolti alla fotocamera.
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of contourPx) {
    x0 = Math.min(x0, p[0]);
    y0 = Math.min(y0, p[1]);
    x1 = Math.max(x1, p[0]);
    y1 = Math.max(y1, p[1]);
  }
  const margin = Math.max(2, 0.02 * Math.max(x1 - x0, y1 - y0));
  x0 -= margin;
  y0 -= margin;
  x1 += margin;
  y1 += margin;
  const cell = Math.max(x1 - x0, y1 - y0) / resolution;
  const width = Math.max(1, Math.ceil((x1 - x0) / cell));
  const height = Math.max(1, Math.ceil((y1 - y0) / cell));
  const depth = new Float64Array(width * height).fill(Infinity);
  for (let t = 0; t < triangleCount; t++) {
    if (!(cosines[t] > 0)) continue;
    const ids = [index[t * 3] * 3, index[t * 3 + 1] * 3, index[t * 3 + 2] * 3];
    if (ids.some((k) => Number.isNaN(pixel[k]))) continue;
    const px = ids.map((k) => (pixel[k] - x0) / cell);
    const py = ids.map((k) => (pixel[k + 1] - y0) / cell);
    const pz = ids.map((k) => pixel[k + 2]);
    const minX = Math.max(0, Math.floor(Math.min(...px)));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(...px)));
    const minY = Math.max(0, Math.floor(Math.min(...py)));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(...py)));
    if (minX > maxX || minY > maxY) continue;
    const area = (px[1] - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (py[1] - py[0]);
    if (Math.abs(area) < 1e-12) {
      // Triangolo degenere sulla foto: segna solo la cella del baricentro.
      const i = Math.floor((px[0] + px[1] + px[2]) / 3);
      const j = Math.floor((py[0] + py[1] + py[2]) / 3);
      if (i >= 0 && j >= 0 && i < width && j < height) depth[j * width + i] = Math.min(depth[j * width + i], Math.min(...pz));
      continue;
    }
    for (let j = minY; j <= maxY; j++) {
      for (let i = minX; i <= maxX; i++) {
        const sx = i + 0.5;
        const sy = j + 0.5;
        const w0 = ((px[1] - sx) * (py[2] - sy) - (px[2] - sx) * (py[1] - sy)) / area;
        const w1 = ((px[2] - sx) * (py[0] - sy) - (px[0] - sx) * (py[2] - sy)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;
        const z = w0 * pz[0] + w1 * pz[1] + w2 * pz[2];
        const k = j * width + i;
        if (z < depth[k]) depth[k] = z;
      }
    }
  }

  let count = 0;
  let hidden = 0;
  let grazing = 0;
  for (let t = 0; t < triangleCount; t++) {
    const ids = [index[t * 3] * 3, index[t * 3 + 1] * 3, index[t * 3 + 2] * 3];
    const u = (pixel[ids[0]] + pixel[ids[1]] + pixel[ids[2]]) / 3;
    const v = (pixel[ids[0] + 1] + pixel[ids[1] + 1] + pixel[ids[2] + 1]) / 3;
    if (!Number.isFinite(u) || !Number.isFinite(v) || !pointInPolygon(u, v, contourPx)) continue;
    if (!(cosines[t] > 0)) continue;
    const z = (pixel[ids[0] + 2] + pixel[ids[1] + 2] + pixel[ids[2] + 2]) / 3;
    const i = Math.floor((u - x0) / cell);
    const j = Math.floor((v - y0) / cell);
    const front = i < 0 || j < 0 || i >= width || j >= height ? z : depth[j * width + i];
    if (z > front * (1 + tolerance) + 0.5) {
      hidden++;
      continue;
    }
    if (cosines[t] < minCos) {
      grazing++;
      continue;
    }
    selected[t] = 1;
    count++;
  }
  return { selected, count, hidden, grazing };
}
