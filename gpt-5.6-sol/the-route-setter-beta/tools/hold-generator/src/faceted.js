// Volumi sfaccettati: inviluppo convesso di un poligono di base (z = 0) e di vertici
// superiori. Ogni faccia piana è triangolata a parte con i fori come buchi; i fori sono
// perpendicolari alla faccia su cui cadono.
import { Vector3 } from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';
import {
  basisFromNormal, constrainedTriangulation, cross3, distPointSegment, dot3, hexGrid,
  norm3, pointInPolygon, polygonBBox, signedArea, sub3, add3, mul3, PointGrid, len3,
} from './geom2d.js';
import { buildHole, holeOuterRadius } from './holes.js';

export function buildFaceted(spec) {
  const sh = spec.shape;
  const L = spec.size.x, W = spec.size.y, H = spec.size.z;
  if (!Array.isArray(sh.base) || sh.base.length < 3) throw new Error('shape.base: servono almeno 3 punti [u, v]');
  if (!Array.isArray(sh.top) || sh.top.length < 1) throw new Error('shape.top: serve almeno un punto [u, v, w]');
  const all = [...sh.base.map(([u, v]) => [u, v, 0]), ...sh.top];
  const bbU = polygonBBox(all), maxW = Math.max(...sh.top.map((p) => p[2]));
  if (!(maxW > 0)) throw new Error('shape.top: almeno un punto deve avere w > 0');
  const mapUV = ([u, v]) => [-L / 2 + ((u - bbU.minX) * L) / (bbU.maxX - bbU.minX), -W / 2 + ((v - bbU.minY) * W) / (bbU.maxY - bbU.minY)];
  // centro della base sull'origine
  const baseMM = sh.base.map(mapUV);
  const bbB = polygonBBox(baseMM);
  const off = [(bbB.minX + bbB.maxX) / 2, (bbB.minY + bbB.maxY) / 2];
  const toXY = (uv) => { const [x, y] = mapUV(uv); return [x - off[0], y - off[1]]; };
  const P = [
    ...sh.base.map((uv) => [...toXY(uv), 0]),
    ...sh.top.map(([u, v, w]) => [...toXY([u, v]), (w / maxW) * H]),
  ];
  for (const p of sh.top) if (!(p[2] > 0)) throw new Error('shape.top: ogni punto deve avere w > 0 (i punti a quota 0 vanno in shape.base)');

  // --- inviluppo convesso e raggruppamento dei triangoli complanari in facce
  const vecs = P.map((p) => new Vector3(p[0], p[1], p[2]));
  const hull = new ConvexHull().setFromPoints(vecs);
  const triFaces = [];
  for (const f of hull.faces) {
    const loop = []; let e = f.edge;
    do { loop.push(vecs.indexOf(e.head().point)); e = e.next; } while (e !== f.edge);
    for (let k = 1; k + 1 < loop.length; k++) triFaces.push([loop[0], loop[k], loop[k + 1]]);
  }
  const used = new Set(triFaces.flat());
  P.forEach((_, i) => { if (!used.has(i)) throw new Error(`il punto ${i < sh.base.length ? `base[${i}]` : `top[${i - sh.base.length}]`} è interno al volume: rimuovilo (i volumi sono convessi)`); });
  const triN = triFaces.map(([a, b, c]) => norm3(cross3(sub3(P[b], P[a]), sub3(P[c], P[a]))));
  const group = triFaces.map((_, i) => i);
  const find = (i) => (group[i] === i ? i : (group[i] = find(group[i])));
  const edgeOwner = new Map();
  triFaces.forEach((t, i) => t.forEach((a, k) => {
    const b = t[(k + 1) % 3];
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (edgeOwner.has(key)) { const j = edgeOwner.get(key); if (dot3(triN[i], triN[j]) > 1 - 1e-7) group[find(i)] = find(j); } else edgeOwner.set(key, i);
  }));
  const faces = new Map();
  triFaces.forEach((t, i) => { const g = find(i); if (!faces.has(g)) faces.set(g, []); faces.get(g).push(i); });
  const faceList = [...faces.values()].map((tris) => {
    // contorno della faccia: lati presenti una sola volta, concatenati
    const cnt = new Map();
    for (const ti of tris) { const t = triFaces[ti]; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; const key = a < b ? `${a},${b}` : `${b},${a}`; cnt.set(key, (cnt.get(key) || 0) + 1); } }
    const next = new Map();
    for (const ti of tris) { const t = triFaces[ti]; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; const key = a < b ? `${a},${b}` : `${b},${a}`; if (cnt.get(key) === 1) next.set(a, b); } }
    const start = Math.min(...next.keys());
    const loop = [start];
    for (let v = next.get(start); v !== start; v = next.get(v)) { loop.push(v); if (loop.length > next.size) throw new Error('faccia non valida'); }
    let n = [0, 0, 0];
    for (const ti of tris) { const [a, b, c] = triFaces[ti]; n = add3(n, cross3(sub3(P[b], P[a]), sub3(P[c], P[a]))); }
    n = norm3(n);
    return { loop, n };
  });
  const bottom = faceList.filter((f) => f.n[2] < -1 + 1e-9);
  if (bottom.length !== 1 || bottom[0].loop.some((i) => P[i][2] !== 0)) throw new Error('la base del volume deve essere un\'unica faccia a z = 0');

  // --- fori: proiezione verticale sulla faccia superiore colpita
  const faceHoles = faceList.map(() => []);
  const holes = spec.holes.map((h, i) => {
    const label = `foro #${i} (${h.type})`;
    if (h.through) throw new Error(`${label}: i fori passanti non sono supportati sui volumi sfaccettati`);
    if (h.onEdge) {
      // vicino a uno spigolo di base: [i, j] indici in shape.base, t lungo lo spigolo, inset (mm) nella faccia
      const [i, j] = h.onEdge;
      const fi = faceList.findIndex((f) => f.n[2] > -0.99 && f.loop.includes(i) && f.loop.includes(j));
      if (fi < 0) throw new Error(`${label}: nessuna faccia laterale contiene lo spigolo base[${i}]-base[${j}]`);
      const f = faceList[fi];
      const e = norm3(sub3(P[j], P[i]));
      let d = norm3(cross3(f.n, e));
      const cen = f.loop.reduce((a, k) => add3(a, mul3(P[k], 1 / f.loop.length)), [0, 0, 0]);
      if (dot3(d, sub3(cen, P[i])) < 0) d = mul3(d, -1);
      const c = add3(add3(P[i], mul3(sub3(P[j], P[i]), h.t ?? 0.5)), mul3(d, h.inset ?? 30));
      const built = buildHole(h, c, f.n, (p) => p, label);
      faceHoles[fi].push({ def: h, label, center: c, R0: holeOuterRadius(h), ...built });
      return built;
    }
    const [x, y] = toXY(h.at);
    let best = null;
    faceList.forEach((f, fi) => {
      if (f.n[2] <= 0.02) return;
      const poly = f.loop.map((k) => [P[k][0], P[k][1]]);
      if (!pointInPolygon(x, y, poly)) return;
      const p0 = P[f.loop[0]];
      const z = p0[2] - (f.n[0] * (x - p0[0]) + f.n[1] * (y - p0[1])) / f.n[2];
      if (!best || z > best.z) best = { fi, z };
    });
    if (!best) throw new Error(`${label}: nessuna faccia superiore sopra il punto ${JSON.stringify(h.at)}`);
    const f = faceList[best.fi];
    const c = [x, y, best.z];
    const built = buildHole(h, c, f.n, (p) => p, label);
    faceHoles[best.fi].push({ def: h, label, center: c, R0: holeOuterRadius(h), ...built });
    return built;
  });

  const patches = [];
  faceList.forEach((f, fi) => {
    const o = P[f.loop[0]];
    const [e1, e2] = basisFromNormal(f.n);
    const to2 = (p) => { const d = sub3(p, o); return [dot3(d, e1), dot3(d, e2)]; };
    const poly2 = f.loop.map((k) => to2(P[k]));
    if (signedArea(poly2) <= 0) throw new Error('orientamento faccia inatteso');
    const pos3 = [], pts2 = [], loops = [];
    const addLoop = (p3s) => { const s = pts2.length; p3s.forEach((p) => { pos3.push(p); pts2.push(to2(p)); }); loops.push(p3s.map((_, i) => s + i)); };
    addLoop(f.loop.map((k) => P[k]));
    const hs = faceHoles[fi];
    const rims2 = [];
    for (const h of hs) {
      const rim2 = h.rim.map(to2);
      for (const q of rim2) {
        let dmin = Infinity;
        for (let k = 0; k < poly2.length; k++) { const a = poly2[k], b = poly2[(k + 1) % poly2.length]; dmin = Math.min(dmin, distPointSegment(q[0], q[1], a[0], a[1], b[0], b[1])); }
        if (!pointInPolygon(q[0], q[1], poly2) || dmin < 1) throw new Error(`${h.label}: troppo vicino allo spigolo della faccia (serve almeno 1 mm di margine)`);
      }
      rims2.push({ poly: rim2, c: to2(h.center), R: h.R0 });
      addLoop([...h.rim].reverse());
    }
    for (let a = 0; a < rims2.length; a++) for (let b = a + 1; b < rims2.length; b++) {
      if (Math.hypot(rims2[a].c[0] - rims2[b].c[0], rims2[a].c[1] - rims2[b].c[1]) < rims2[a].R + rims2[b].R + 1.5) throw new Error(`${hs[a].label} e ${hs[b].label} si sovrappongono`);
    }
    // punti interni: anello attorno a ogni foro + griglia rada, per triangoli ben proporzionati
    const area = signedArea(poly2);
    const g = Math.max(15, Math.sqrt(area / 250));
    const grid = new PointGrid(g / 2);
    pts2.forEach((p) => grid.add(p[0], p[1], g * 0.6));
    const edgeDist = (x, y) => { let d = Infinity; for (let k = 0; k < poly2.length; k++) { const a = poly2[k], b = poly2[(k + 1) % poly2.length]; d = Math.min(d, distPointSegment(x, y, a[0], a[1], b[0], b[1])); } return d; };
    const plane = (x, y) => (f.n[2] < -1 + 1e-9 ? [o[0] + e1[0] * x + e2[0] * y, o[1] + e1[1] * x + e2[1] * y, 0] : add3(o, add3(mul3(e1, x), mul3(e2, y))));
    const tryAdd = (x, y, sp) => {
      if (!pointInPolygon(x, y, poly2) || edgeDist(x, y) < 0.4 * sp) return;
      for (const r of rims2) if (Math.hypot(x - r.c[0], y - r.c[1]) < r.R + 0.4 * sp) return;
      if (grid.near(x, y, sp, 0.6)) return;
      grid.add(x, y, sp); pts2.push([x, y]); pos3.push(plane(x, y));
    };
    for (const r of rims2) {
      const rr = r.R * 1.8, cnt = 12;
      for (let i = 0; i < cnt; i++) tryAdd(r.c[0] + rr * Math.cos((2 * Math.PI * i) / cnt), r.c[1] + rr * Math.sin((2 * Math.PI * i) / cnt), (2 * Math.PI * rr) / cnt);
    }
    for (const [x, y] of hexGrid(polygonBBox(poly2), g)) tryAdd(x, y, g);
    const tris = constrainedTriangulation(pts2, loops, (x, y) => pointInPolygon(x, y, poly2) && !rims2.some((r) => pointInPolygon(x, y, r.poly)));
    patches.push({ name: `face${fi}`, positions: pos3, triangles: tris, shading: 'flat', normal: f.n });
  });
  for (const h of holes) patches.push(...h.patches);
  return { patches, info: { faces: faceList.length, holes: holes.length, hullEdgeMin: Math.min(...triFaces.map(([a, b]) => len3(sub3(P[a], P[b])))) } };
}
