// Prese organiche: superficie superiore z = h(x, y) sopra l'impronta, parete laterale
// verticale (edgeHeight) e base piana a z = 0. La superficie è triangolata con Delaunay
// vincolato e raffinata in modo adattivo (più punti dove curva o è ripida).
import {
  PointGrid, SegmentGrid, closedCatmullRom, constrainedTriangulation, distPointSegment,
  hexGrid, pointInPolygon, polygonBBox, resampleClosed, signedArea, norm3,
} from './geom2d.js';
import { buildHole, holeOuterRadius } from './holes.js';

const smoothstep = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

const PROFILES = {
  smooth: (r) => (r < 1 ? 0.5 * (1 + Math.cos(Math.PI * r)) : 0),
  gauss: (r) => (r < 2.5 ? Math.exp(-4 * r * r) : 0),
  dish: (r) => (r < 1 ? Math.sqrt(1 - r * r) : 0),
  plateau: (r) => (r < 0.6 ? 1 : r < 1 ? smoothstep(1, 0.6, r) : 0),
  // incasso/rilievo piatto con bordo netto (ali ribassate, gradini)
  mesa: (r) => (r < 0.86 ? 1 : r < 1 ? smoothstep(1, 0.86, r) : 0),
};

/** Contorno normalizzato in [-1,1]² (prima della scala in mm). */
function outlineNormalized(o) {
  const t = o.type || 'ellipse';
  const pts = [];
  const S = 2048;
  if (t === 'ellipse' || t === 'superellipse') {
    const e = t === 'ellipse' ? 2 : o.exponent || 2.5;
    for (let i = 0; i < S; i++) {
      const a = (2 * Math.PI * i) / S, c = Math.cos(a), s = Math.sin(a);
      pts.push([Math.sign(c) * Math.pow(Math.abs(c), 2 / e), Math.sign(s) * Math.pow(Math.abs(s), 2 / e)]);
    }
  } else if (t === 'egg') {
    // Ovale asimmetrico: taper > 0 allarga il lato +u e restringe il lato -u.
    const k = o.taper ?? 0.3;
    for (let i = 0; i < S; i++) {
      const a = (2 * Math.PI * i) / S, u = Math.cos(a);
      pts.push([u, Math.sin(a) * (1 + k * u) / (1 + Math.abs(k))]);
    }
  } else if (t === 'spline') {
    if (!Array.isArray(o.points) || o.points.length < 4) throw new Error('outline spline: servono almeno 4 punti di controllo');
    pts.push(...closedCatmullRom(o.points, Math.ceil(S / o.points.length)));
  } else throw new Error(`outline.type "${t}" sconosciuto (ellipse, superellipse, egg, spline)`);
  if (signedArea(pts) < 0) pts.reverse();
  // normalizza il riquadro esattamente a [-1,1]²
  const bb = polygonBBox(pts);
  return pts.map(([x, y]) => [-1 + (2 * (x - bb.minX)) / (bb.maxX - bb.minX), -1 + (2 * (y - bb.minY)) / (bb.maxY - bb.minY)]);
}

export function buildOrganic(spec, opts) {
  const sh = spec.shape;
  const L = spec.size.x, W = spec.size.y, H = spec.size.z;
  const e = sh.edgeHeight ?? 2;
  if (!(e > 0 && e < H)) throw new Error('shape.edgeHeight deve essere > 0 e minore di size.z');
  const toMM = ([u, v]) => [(u * L) / 2, (v * W) / 2];
  const target = spec.targetTriangles;

  // --- contorno in mm, ricampionato a passo costante
  const dense = outlineNormalized(sh.outline || {}).map(toMM);
  const area2 = Math.abs(signedArea(dense));
  let ell = Math.sqrt(area2 / (0.433 * target * 0.45)); // lato medio iniziale (mm)
  const perim = resampleClosed(dense, dense.length).length;
  const M = Math.max(160, Math.min(1400, Math.round(perim / (0.55 * ell))));
  let outline = resampleClosed(dense, M).points;
  { // riporta il riquadro esattamente a L x W, centrato
    const bb = polygonBBox(outline);
    outline = outline.map(([x, y]) => [-L / 2 + ((x - bb.minX) * L) / (bb.maxX - bb.minX), -W / 2 + ((y - bb.minY) * W) / (bb.maxY - bb.minY)]);
  }
  const outlineSpacing = perim / M;

  // --- coordinata radiale "stellata" rispetto all'apice
  const apex = toMM(sh.apex || [0, 0]);
  if (!pointInPolygon(apex[0], apex[1], outline)) throw new Error('shape.apex è fuori dal contorno');
  const NA = 4096, Rtab = new Float64Array(NA + 1);
  {
    // raggio del contorno per angolo; verifica che il contorno sia stellato rispetto all'apice
    let prev = null, turn = 0;
    for (const p of outline) {
      const a = Math.atan2(p[1] - apex[1], p[0] - apex[0]);
      if (prev !== null) { let d = a - prev; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (d <= 0) throw new Error('il contorno non è stellato rispetto a shape.apex: sposta l\'apice'); turn += d; }
      prev = a;
    }
    for (let k = 0; k <= NA; k++) {
      const a = -Math.PI + (2 * Math.PI * k) / NA, dx = Math.cos(a), dy = Math.sin(a);
      let best = 0;
      for (let i = 0; i < outline.length; i++) {
        const p = outline[i], q = outline[(i + 1) % outline.length];
        const ex = q[0] - p[0], ey = q[1] - p[1];
        const den = dx * ey - dy * ex; if (Math.abs(den) < 1e-14) continue;
        const wx = p[0] - apex[0], wy = p[1] - apex[1];
        const t = (wx * ey - wy * ex) / den, s = (wx * dy - wy * dx) / den;
        if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.max(best, t);
      }
      Rtab[k] = best;
    }
  }
  const radiusAt = (a) => { const f = ((a + Math.PI) / (2 * Math.PI)) * NA; const k = Math.min(NA - 1, Math.max(0, Math.floor(f))); const t = f - k; return Rtab[k] * (1 - t) + Rtab[k + 1] * t; };
  const flange = sh.flangeWidth || 0;
  const pa = sh.profile?.a ?? 2, pb = sh.profile?.b ?? 2;
  const tilt = sh.tilt || [0, 0];
  const fadeBand = sh.featureEdgeFade ?? 0.15;
  const features = (sh.features || []).map((f, i) => {
    if (!PROFILES[f.profile || 'smooth']) throw new Error(`feature #${i}: profile "${f.profile}" sconosciuto (${Object.keys(PROFILES).join(', ')})`);
    const sign = f.type === 'dent' || f.type === 'groove' ? -1 : f.type === 'bump' || f.type === 'ridge' ? 1 : null;
    if (sign === null) throw new Error(`feature #${i}: type "${f.type}" sconosciuto (bump, dent, ridge, groove)`);
    const ang = ((f.angle || 0) * Math.PI) / 180;
    return { ...f, sign, prof: PROFILES[f.profile || 'smooth'], ca: Math.cos(ang), sa: Math.sin(ang), rr: Array.isArray(f.radius) ? f.radius : [f.radius, f.radius] };
  });
  const featureAt = (u, v) => {
    let sum = 0;
    for (const f of features) {
      let r, amp = f.amount;
      if (f.type === 'bump' || f.type === 'dent') {
        const du = u - f.center[0], dv = v - f.center[1];
        const x = du * f.ca + dv * f.sa, y = -du * f.sa + dv * f.ca;
        r = Math.hypot(x / f.rr[0], y / f.rr[1]);
      } else {
        // ridge/groove lungo una polilinea; taper = [fattore inizio, fattore fine]
        let best = Infinity, bestT = 0, acc = 0, tot = 0;
        const P = f.path; const segL = [];
        for (let i = 0; i + 1 < P.length; i++) { segL.push(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1])); tot += segL[i]; }
        for (let i = 0; i + 1 < P.length; i++) {
          const ax = P[i][0], ay = P[i][1], bx = P[i + 1][0], by = P[i + 1][1];
          const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
          const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / l2));
          const d = Math.hypot(u - ax - t * dx, v - ay - t * dy);
          if (d < best) { best = d; bestT = (acc + t * segL[i]) / tot; }
          acc += segL[i];
        }
        r = best / f.width;
        if (f.taper) amp *= f.taper[0] + (f.taper[1] - f.taper[0]) * bestT;
      }
      sum += f.sign * amp * f.prof(r);
    }
    return sum;
  };
  const rawH = (x, y) => {
    const dx = x - apex[0], dy = y - apex[1];
    const R = radiusAt(Math.atan2(dy, dx));
    const d = Math.hypot(dx, dy);
    const sd = d / Math.max(1e-9, R - flange);
    const dome = sd < 1 ? Math.pow(1 - Math.pow(sd, pa), 1 / pb) : 0;
    const u = (2 * x) / L, v = (2 * y) / W;
    const tf = Math.max(0, 1 + tilt[0] * u + tilt[1] * v);
    const fade = sd <= 1 - fadeBand ? 1 : 1 - smoothstep(1 - fadeBand, 1, sd);
    return Math.max(0, dome * tf + featureAt(u, v) * fade);
  };
  // stima del massimo su griglia fine
  let hnMax = 0;
  for (let i = 0; i <= 300; i++) for (let j = 0; j <= 300; j++) {
    const x = -L / 2 + (L * i) / 300, y = -W / 2 + (W * j) / 300;
    if (pointInPolygon(x, y, outline)) hnMax = Math.max(hnMax, rawH(x, y));
  }
  if (hnMax <= 0) throw new Error('la superficie ha altezza nulla: controlla profile/features');
  const hz = (x, y) => e + ((H - e) * rawH(x, y)) / hnMax;

  // --- fori (asse Z o normale alla superficie)
  const holes = spec.holes.map((h, i) => {
    const label = `foro #${i} (${h.type})`;
    const [x0, y0] = toMM(h.at);
    if (!pointInPolygon(x0, y0, outline)) throw new Error(`${label}: centro fuori dall'impronta`);
    const c = [x0, y0, hz(x0, y0)];
    let n = [0, 0, 1];
    if (h.axis === 'normal') {
      const d = 0.25;
      const gx = (hz(x0 + d, y0) - hz(x0 - d, y0)) / (2 * d), gy = (hz(x0, y0 + d) - hz(x0, y0 - d)) / (2 * d);
      n = norm3([-gx, -gy, 1]);
      if (n[2] < 0.35) throw new Error(`${label}: superficie troppo ripida per un foro perpendicolare`);
    }
    const place = (p, ax) => {
      if (ax[2] === 1 && ax[0] === 0 && ax[1] === 0) return [p[0], p[1], hz(p[0], p[1])];
      let lo = -40, hi = 40;
      for (let it = 0; it < 60; it++) {
        const t = (lo + hi) / 2, q = [p[0] + t * ax[0], p[1] + t * ax[1], p[2] + t * ax[2]];
        if (q[2] - hz(q[0], q[1]) > 0) hi = t; else lo = t;
      }
      const t = (lo + hi) / 2, x = p[0] + t * ax[0], y = p[1] + t * ax[1];
      return [x, y, hz(x, y)];
    };
    const built = buildHole(h, c, n, place, label);
    const rim2 = built.rim.map((p) => [p[0], p[1]]);
    if (signedArea(rim2) <= 0) throw new Error(`${label}: bordo del foro non valido (superficie troppo inclinata?)`);
    for (const p of rim2) {
      if (!pointInPolygon(p[0], p[1], outline)) throw new Error(`${label}: il foro esce dall'impronta, avvicinalo al centro`);
      let dmin = Infinity;
      for (let k = 0; k < outline.length; k++) { const a = outline[k], b = outline[(k + 1) % outline.length]; dmin = Math.min(dmin, distPointSegment(p[0], p[1], a[0], a[1], b[0], b[1])); }
      if (dmin < 1) throw new Error(`${label}: il bordo del foro è a ${dmin.toFixed(2)} mm dal contorno (minimo 1 mm)`);
    }
    return { def: h, label, center: c, n, R0: holeOuterRadius(h), ...built, rim2 };
  });
  for (let i = 0; i < holes.length; i++) for (let j = i + 1; j < holes.length; j++) {
    const a = holes[i], b = holes[j];
    if (Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1]) < a.R0 + b.R0 + 1.5) throw new Error(`${a.label} e ${b.label} si sovrappongono`);
  }

  // --- punti della superficie superiore
  const holePatchTris = holes.reduce((s, h) => s + h.patches.reduce((t, p) => t + p.triangles.length, 0), 0);
  const topTarget = Math.max(2000, target - 2 * M - Math.round(0.4 * M) - holePatchTris - 400);
  // lato di riferimento ricalcolato sull'area 3D approssimata
  {
    let a3 = 0, n = 0; const step = 160;
    for (let i = 0; i < step; i++) for (let j = 0; j < step; j++) {
      const x = -L / 2 + (L * (i + 0.5)) / step, y = -W / 2 + (W * (j + 0.5)) / step;
      if (!pointInPolygon(x, y, outline)) continue;
      const d = 0.2, gx = (hz(x + d, y) - hz(x - d, y)) / (2 * d), gy = (hz(x, y + d) - hz(x, y - d)) / (2 * d);
      a3 += Math.min(6, Math.sqrt(1 + gx * gx + gy * gy)); n++;
    }
    const a3mm = (a3 / n) * area2;
    ell = Math.sqrt(a3mm / (0.433 * topTarget * 0.55));
  }
  const pts = []; const isConstraint = []; const loops = [];
  const grid = new PointGrid(Math.max(0.5, ell / 2));
  const segs = new SegmentGrid(Math.max(1, ell));
  const addLoop = (poly) => {
    const start = pts.length, loop = [];
    poly.forEach((p, i) => { pts.push([p[0], p[1]]); isConstraint.push(true); loop.push(start + i); grid.add(p[0], p[1], ell * 0.3); });
    for (let i = 0; i < poly.length; i++) segs.add(poly[i], poly[(i + 1) % poly.length]);
    loops.push(loop);
    return loop;
  };
  const outlineLoop = addLoop(outline);
  const rimLoops = holes.map((h) => addLoop([...h.rim2].reverse()));
  const inDomain = (x, y) => {
    if (!pointInPolygon(x, y, outline)) return false;
    for (const h of holes) if (Math.hypot(x - h.center[0], y - h.center[1]) < h.R0 * 3 && pointInPolygon(x, y, h.rim2)) return false;
    return true;
  };
  const tryAdd = (x, y, sp) => {
    if (!inDomain(x, y)) return false;
    if (segs.minDist(x, y, sp) < 0.35 * sp) return false;
    if (grid.near(x, y, sp, 0.55)) return false;
    pts.push([x, y]); isConstraint.push(false); grid.add(x, y, sp);
    return true;
  };
  // anelli di gradazione attorno ai fori
  for (const h of holes) {
    const seg0 = (2 * Math.PI * h.R0) / h.def.segments;
    for (let k = 1; k < 12; k++) {
      const r = h.R0 * Math.pow(1.45, k);
      const sp = Math.min(ell, seg0 * Math.pow(1.45, k));
      const cnt = Math.max(8, Math.ceil((2 * Math.PI * r) / sp));
      for (let i = 0; i < cnt; i++) {
        const a = (2 * Math.PI * (i + 0.5 * (k % 2))) / cnt;
        tryAdd(h.center[0] + r * Math.cos(a), h.center[1] + r * Math.sin(a), sp);
      }
      if (sp >= ell) break;
    }
  }
  // contorni delle feature a labbro netto (dish/plateau): i triangoli seguono lo spigolo
  for (const f of features) {
    if (f.type !== 'bump' && f.type !== 'dent') continue;
    const rings = f.profile === 'dish' ? [1, 0.985, 1.02, 0.95, 0.9] : f.profile === 'plateau' ? [1, 0.6, 0.8] : f.profile === 'mesa' ? [1, 0.86, 0.93] : [];
    for (const rk of rings) {
      const sp = Math.max(outlineSpacing * 0.6, ell * (rk === 1 ? 0.35 : 0.5));
      const cnt = Math.ceil((Math.PI * (f.rr[0] * L + f.rr[1] * W) * rk) / 2 / sp);
      for (let i = 0; i < cnt; i++) {
        const t = (2 * Math.PI * i) / cnt;
        const x = rk * f.rr[0] * Math.cos(t), y = rk * f.rr[1] * Math.sin(t);
        const u = f.center[0] + x * f.ca - y * f.sa, v = f.center[1] + x * f.sa + y * f.ca;
        tryAdd((u * L) / 2, (v * W) / 2, sp);
      }
    }
  }
  // anelli di bordo: seguono la cupola dove sale ripida dal contorno
  {
    const ringS = [];
    const prof = (sd) => (sd < 1 ? Math.pow(1 - Math.pow(sd, pa), 1 / pb) : 0);
    // lunghezza d'arco del profilo da sd=1 verso l'interno, con raggio medio e altezza in mm
    const Rm = Math.sqrt(area2 / Math.PI), Hm = (H - e) / hnMax;
    let acc = 0, next = Math.min(ell, outlineSpacing * 1.2);
    let prevR = Rm, prevZ = 0;
    if (flange > 0) ringS.push(1);
    for (let i = 1; i <= 4000; i++) {
      const sd = 1 - (0.5 * i) / 4000;
      const r = sd * Rm, z = prof(sd) * Hm;
      acc += Math.hypot(r - prevR, z - prevZ); prevR = r; prevZ = z;
      if (acc >= next) { ringS.push(sd); next = acc + Math.min(ell, outlineSpacing * 1.2 * Math.pow(1.35, ringS.length)); }
      if (ringS.length > 14 || (1 - sd) * Rm > 6 * ell) break;
    }
    for (const sd of ringS) {
      for (let i = 0; i < outline.length; i++) {
        const p = outline[i], dx = p[0] - apex[0], dy = p[1] - apex[1], d = Math.hypot(dx, dy);
        const flN = flange > 0 ? flange : 0;
        const k = (sd * (d - flN)) / d;
        tryAdd(apex[0] + dx * k, apex[1] + dy * k, Math.max(outlineSpacing, Math.min(ell, (1 - sd) * Rm * 0.8)));
      }
    }
  }
  const bb = polygonBBox(outline);
  for (const [x, y] of hexGrid(bb, ell)) tryAdd(x, y, ell);

  // --- raffinamento adattivo fino al budget di triangoli
  const constraintEdge = new Set();
  for (const loop of loops) for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; constraintEdge.add(a < b ? `${a},${b}` : `${b},${a}`); }
  let tris = constrainedTriangulation(pts, loops, inDomain);
  const zCache = [];
  const zOf = (i) => { if (zCache[i] === undefined) zCache[i] = i < outline.length ? e : hz(pts[i][0], pts[i][1]); return zCache[i]; };
  const minSpacing = Math.max(0.25, ell * 0.08);
  for (let iter = 0; iter < 40 && tris.length < topTarget; iter++) {
    const seen = new Set(), cand = [];
    for (const t of tris) for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (seen.has(key)) continue; seen.add(key);
      if (constraintEdge.has(key)) continue;
      const mx = (pts[a][0] + pts[b][0]) / 2, my = (pts[a][1] + pts[b][1]) / 2;
      const l2 = Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
      if (l2 < 2 * minSpacing) continue;
      const za = zOf(a), zb = zOf(b), zm = hz(mx, my);
      const l3 = Math.hypot(l2, za - zb);
      const slope = Math.abs(za - zb) / l2;
      const dev = Math.abs(zm - (za + zb) / 2) / Math.sqrt(1 + slope * slope);
      const score = Math.max(l3 / ell, dev / (ell * 0.04));
      if (score > 1) cand.push([score, mx, my, l2]);
    }
    if (!cand.length) break;
    cand.sort((p, q) => q[0] - p[0] || p[1] - q[1] || p[2] - q[2]);
    const budget = Math.max(1, Math.floor((topTarget - tris.length) / 2));
    let added = 0;
    for (const [, x, y, l2] of cand) {
      if (added >= budget) break;
      if (tryAdd(x, y, Math.max(minSpacing, l2 * 0.5))) added++;
    }
    if (!added) break;
    tris = constrainedTriangulation(pts, loops, inDomain);
  }

  // --- patch: superficie, parete, base, fori
  const patches = [];
  const topPos = pts.map((p, i) => [p[0], p[1], zOf(i)]);
  // i vertici dei bordi dei fori devono coincidere esattamente con quelli degli anelli
  holes.forEach((h, hi) => { const loop = rimLoops[hi]; const n = loop.length; loop.forEach((idx, k) => { topPos[idx] = h.rim[n - 1 - k]; }); });
  patches.push({ name: 'top', positions: topPos, triangles: tris, shading: 'smooth' });

  const wallPos = [], wallTris = [];
  outline.forEach((p) => { wallPos.push([p[0], p[1], 0]); });
  outline.forEach((p) => { wallPos.push([p[0], p[1], e]); });
  for (let i = 0; i < M; i++) { const j = (i + 1) % M; wallTris.push([i, j, M + j], [i, M + j, M + i]); }
  patches.push({ name: 'wall', positions: wallPos, triangles: wallTris, shading: 'smooth' });

  // base: contorno + anelli dei fori passanti, con pochi punti interni
  const bPts = [], bLoops = [];
  const bLoop = (poly) => { const s = bPts.length; poly.forEach((p) => bPts.push(p)); bLoops.push(poly.map((_, i) => s + i)); };
  bLoop(outline.map((p) => [p[0], p[1], 0]));
  const through = holes.filter((h) => h.baseRing);
  through.forEach((h) => bLoop([...h.baseRing].reverse()));
  const bGrid = new PointGrid(ell);
  bPts.forEach((p) => bGrid.add(p[0], p[1], outlineSpacing * 2));
  const bSp = Math.max(ell * 3, Math.sqrt(area2 / 300));
  const inBase = (x, y) => pointInPolygon(x, y, outline) && !through.some((h) => Math.hypot(x - h.center[0], y - h.center[1]) < h.def.shaftDiameter);
  for (const [x, y] of hexGrid(bb, bSp)) {
    if (!inBase(x, y) || segs.minDist(x, y, bSp) < 0.4 * bSp || bGrid.near(x, y, bSp, 0.5)) continue;
    bPts.push([x, y, 0]); bGrid.add(x, y, bSp);
  }
  const baseTris = constrainedTriangulation(bPts.map((p) => [p[0], p[1]]), bLoops, (x, y) => pointInPolygon(x, y, outline) && !through.some((h) => pointInPolygon(x, y, h.baseRing)));
  patches.push({ name: 'base', positions: bPts, triangles: baseTris.map(([a, b, c]) => [a, c, b]), shading: 'flat' });

  for (const h of holes) patches.push(...h.patches);

  // altezza esatta: il massimo campionato sulla griglia può differire da quello dei vertici.
  // Scala solo la parte sopra edgeHeight (continua, identità sotto), una volta per punto.
  let zMax = 0;
  for (const p of patches) for (const q of p.positions) zMax = Math.max(zMax, q[2]);
  const k = (H - e) / (zMax - e);
  const done = new Set();
  for (const p of patches) for (const q of p.positions) {
    if (done.has(q)) continue; done.add(q);
    if (q[2] > e) q[2] = e + (q[2] - e) * k;
  }
  return { patches, info: { outlinePoints: M, edgeLength: ell, topTriangles: tris.length, holes: holes.length } };
}
