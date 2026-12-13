// Utilità geometriche 2D/3D senza dipendenze esterne. Tutto deterministico.
import Delaunator from 'delaunator';
import Constrainautor from '@kninnug/constrainautor';

export const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm3 = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Base ortonormale (e1, e2) perpendicolare a n. */
export function basisFromNormal(n) {
  const ref = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = norm3(cross3(ref, n));
  const e2 = cross3(n, e1);
  return [e1, e2];
}

/** Area con segno di un poligono 2D (positiva se antiorario). */
export function signedArea(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]);
  return a / 2;
}

export function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function distPointSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function polygonBBox(poly) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  return { minX, minY, maxX, maxY };
}

/** Indice spaziale a griglia per test di prossimità tra punti. */
export class PointGrid {
  constructor(cell) { this.cell = cell; this.map = new Map(); }
  key(ix, iy) { return ix * 1000003 + iy; }
  add(x, y, r) {
    const k = this.key(Math.floor(x / this.cell), Math.floor(y / this.cell));
    let b = this.map.get(k); if (!b) { b = []; this.map.set(k, b); }
    b.push([x, y, r]);
  }
  /** true se esiste un punto entro factor*min(r, rq) da (x, y). */
  near(x, y, r, factor) {
    const reach = Math.ceil((r * factor) / this.cell) + 1;
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell);
    for (let ix = cx - reach; ix <= cx + reach; ix++) for (let iy = cy - reach; iy <= cy + reach; iy++) {
      const b = this.map.get(this.key(ix, iy)); if (!b) continue;
      for (const [px, py, pr] of b) if (Math.hypot(px - x, py - y) < factor * Math.min(r, pr)) return true;
    }
    return false;
  }
}

/** Indice spaziale dei segmenti vincolati, per non inserire punti troppo vicini a un bordo. */
export class SegmentGrid {
  constructor(cell) { this.cell = cell; this.map = new Map(); }
  add(a, b) {
    const minX = Math.floor(Math.min(a[0], b[0]) / this.cell), maxX = Math.floor(Math.max(a[0], b[0]) / this.cell);
    const minY = Math.floor(Math.min(a[1], b[1]) / this.cell), maxY = Math.floor(Math.max(a[1], b[1]) / this.cell);
    for (let ix = minX; ix <= maxX; ix++) for (let iy = minY; iy <= maxY; iy++) {
      const k = ix * 1000003 + iy; let l = this.map.get(k); if (!l) { l = []; this.map.set(k, l); } l.push([a, b]);
    }
  }
  minDist(x, y, maxR) {
    const reach = Math.ceil(maxR / this.cell);
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell);
    let best = Infinity;
    for (let ix = cx - reach; ix <= cx + reach; ix++) for (let iy = cy - reach; iy <= cy + reach; iy++) {
      const l = this.map.get(ix * 1000003 + iy); if (!l) continue;
      for (const [a, b] of l) best = Math.min(best, distPointSegment(x, y, a[0], a[1], b[0], b[1]));
    }
    return best;
  }
}

/**
 * Triangolazione di Delaunay vincolata. points: [[x,y]], loops: array di anelli chiusi di indici
 * (bordo esterno + buchi) i cui lati vengono imposti. inside(cx,cy) seleziona i triangoli del dominio.
 * Restituisce triangoli [a,b,c] orientati in senso antiorario.
 */
export function constrainedTriangulation(points, loops, inside) {
  const flat = new Float64Array(points.length * 2);
  points.forEach((p, i) => { flat[2 * i] = p[0]; flat[2 * i + 1] = p[1]; });
  const del = new Delaunator(flat);
  const edges = [];
  for (const loop of loops) for (let i = 0; i < loop.length; i++) edges.push([loop[i], loop[(i + 1) % loop.length]]);
  const con = new Constrainautor(del);
  con.constrainAll(edges);
  const out = [];
  const t = del.triangles;
  for (let i = 0; i < t.length; i += 3) {
    let a = t[i], b = t[i + 1], c = t[i + 2];
    const cx = (points[a][0] + points[b][0] + points[c][0]) / 3;
    const cy = (points[a][1] + points[b][1] + points[c][1]) / 3;
    if (!inside(cx, cy)) continue;
    const cr = (points[b][0] - points[a][0]) * (points[c][1] - points[a][1]) - (points[b][1] - points[a][1]) * (points[c][0] - points[a][0]);
    if (cr === 0) continue;
    if (cr < 0) { const tmp = b; b = c; c = tmp; }
    out.push([a, b, c]);
  }
  return out;
}

/** Griglia esagonale di punti dentro un rettangolo. */
export function hexGrid(bb, spacing) {
  const pts = [];
  const dy = spacing * Math.sqrt(3) / 2;
  let row = 0;
  for (let y = bb.minY + dy / 2; y < bb.maxY; y += dy, row++) {
    const off = (row % 2) * spacing / 2;
    for (let x = bb.minX + off + spacing / 4; x < bb.maxX; x += spacing) pts.push([x, y]);
  }
  return pts;
}

/** Catmull-Rom centripeta chiusa, campionata densamente. */
export function closedCatmullRom(ctrl, samplesPerSeg) {
  const n = ctrl.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    const tj = (a, b, t) => t + Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) + 1e-9;
    const t0 = 0, t1 = tj(p0, p1, t0), t2 = tj(p1, p2, t1), t3 = tj(p2, p3, t2);
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = t1 + ((t2 - t1) * s) / samplesPerSeg;
      const lerp = (a, b, ta, tb) => [((tb - t) * a[0] + (t - ta) * b[0]) / (tb - ta), ((tb - t) * a[1] + (t - ta) * b[1]) / (tb - ta)];
      const A1 = lerp(p0, p1, t0, t1), A2 = lerp(p1, p2, t1, t2), A3 = lerp(p2, p3, t2, t3);
      const B1 = lerp(A1, A2, t0, t2), B2 = lerp(A2, A3, t1, t3);
      out.push(lerp(B1, B2, t1, t2));
    }
  }
  return out;
}

/** Ricampiona una polilinea chiusa a passo costante (in lunghezza d'arco). */
export function resampleClosed(poly, count) {
  const n = poly.length, cum = [0];
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = cum[n], out = [];
  let j = 0;
  for (let k = 0; k < count; k++) {
    const d = (total * k) / count;
    while (cum[j + 1] < d) j++;
    const a = poly[j], b = poly[(j + 1) % n];
    const t = (d - cum[j]) / (cum[j + 1] - cum[j] || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return { points: out, length: total };
}
