// Costruzione dei fori come anelli concentrici. Ogni foro è una sequenza di "stazioni"
// (raggio, quota) dal bordo sulla superficie verso il fondo; tra due anelli consecutivi
// si crea una fascia di triangoli. La risoluzione del foro dipende solo dal foro, non
// dalla dimensione dell'oggetto: un foro da 5 mm su un volume da 1 m costa poche decine di triangoli.
import { add3, mul3, basisFromNormal, sub3, dot3 } from './geom2d.js';

/** Valori predefiniti per tipo di foro (mm). Ogni campo può essere sovrascritto nella spec. */
export const HOLE_DEFAULTS = {
  // Foro bullone M10: passante Ø11 con sede cilindrica per la testa. Asse sempre Z.
  bolt: { axis: 'z', through: true, shaftDiameter: 11, seatDiameter: 24, seatDepth: 10, minFloor: 5, segments: 40 },
  // Vite di fissaggio su presa piccola: passante Ø5 con svasatura 90° Ø10.
  screw: { axis: 'z', through: true, shaftDiameter: 5, countersinkDiameter: 10, countersinkDepth: 2.5, segments: 24 },
  // Vite su macro/volume: svasatura + foro cieco poco profondo, perpendicolare alla superficie.
  blindScrew: { axis: 'normal', through: false, shaftDiameter: 5, countersinkDiameter: 10, countersinkDepth: 2.5, depth: 6, segments: 20 },
  // Inserto filettato su volume: foro cieco cilindrico perpendicolare alla faccia.
  insert: { axis: 'normal', through: false, diameter: 13, depth: 8, chamferDiameter: 17, chamferDepth: 1.5, segments: 24 },
};

export function resolveHole(h, index) {
  const base = HOLE_DEFAULTS[h.type];
  if (!base) throw new Error(`foro #${index}: tipo "${h.type}" sconosciuto (ammessi: ${Object.keys(HOLE_DEFAULTS).join(', ')})`);
  const r = { ...base, ...h };
  if (r.onEdge) { if (!Array.isArray(r.onEdge) || r.onEdge.length !== 2) throw new Error(`foro #${index}: "onEdge" deve essere [i, j] (indici in shape.base)`); }
  else if (!Array.isArray(r.at) || r.at.length !== 2) throw new Error(`foro #${index}: serve "at": [u, v] oppure "onEdge": [i, j]`);
  return r;
}

/** Raggio esterno del foro (bordo sulla superficie), mm. */
export function holeOuterRadius(h) {
  if (h.type === 'bolt') return h.seatDiameter / 2;
  if (h.type === 'insert') return (h.chamferDiameter || h.diameter) / 2;
  return h.countersinkDiameter / 2;
}

/**
 * Costruisce gli anelli del foro.
 * center: punto 3D sulla superficie (mm); n: asse (verso l'esterno del solido);
 * placeOnSurface(p3, n) -> punto 3D sul solido lungo la retta p3 + t n (per il bordo).
 * Restituisce { rim, rings, cap, patches } dove rim è l'anello 0 (sulla superficie,
 * antiorario visto da +n) e patches le fasce di triangoli del foro.
 */
export function buildHole(h, center, n, placeOnSurface, label) {
  const N = h.segments;
  const [e1, e2] = basisFromNormal(n);
  const ringAt = (radius, tOf) => {
    const out = [];
    for (let i = 0; i < N; i++) {
      const a = (2 * Math.PI * i) / N;
      const off = add3(mul3(e1, radius * Math.cos(a)), mul3(e2, radius * Math.sin(a)));
      out.push(tOf(add3(center, off), i));
    }
    return out;
  };
  const R0 = holeOuterRadius(h);
  const rim = ringAt(R0, (p) => placeOnSurface(p, n));
  // t più basso del bordo lungo l'asse (il bordo segue la superficie, che può essere inclinata).
  let tMin = Infinity;
  for (const p of rim) tMin = Math.min(tMin, dot3(sub3(p, center), n));
  const along = (radius, t) => ringAt(radius, (p) => add3(p, mul3(n, t)));

  const rings = [rim];
  const kinds = []; // tipo di ogni fascia: 'wall' (liscia) o 'flat'
  let cap = false, toBase = false;
  if (h.type === 'bolt') {
    const rimMinZ = Math.min(...rim.map((p) => p[2]));
    const floorZ = Math.max(h.minFloor, rimMinZ - h.seatDepth);
    if (rimMinZ - floorZ < 1) throw new Error(`${label}: spessore insufficiente per la sede del bullone (bordo sede a ${rimMinZ.toFixed(1)} mm)`);
    const tf = floorZ - center[2];
    rings.push(along(R0, tf)); kinds.push('wall');
    rings.push(along(h.shaftDiameter / 2, tf)); kinds.push('flat');
    rings.push(along(h.shaftDiameter / 2, -center[2])); kinds.push('wall');
    toBase = true;
  } else if (h.type === 'insert') {
    const t1 = tMin - (h.chamferDepth || 0);
    if (h.chamferDiameter && h.chamferDiameter > h.diameter) { rings.push(along(h.diameter / 2, t1)); kinds.push('cone'); }
    rings.push(along(h.diameter / 2, t1 - h.depth)); kinds.push('wall');
    cap = true;
  } else {
    // screw / blindScrew: svasatura conica + gambo
    const t1 = tMin - h.countersinkDepth;
    rings.push(along(h.shaftDiameter / 2, t1)); kinds.push('cone');
    if (h.through) {
      if (Math.abs(n[2] - 1) > 1e-9) throw new Error(`${label}: un foro passante deve avere asse Z`);
      rings.push(along(h.shaftDiameter / 2, -center[2])); kinds.push('wall');
      toBase = true;
    } else {
      rings.push(along(h.shaftDiameter / 2, t1 - h.depth)); kinds.push('wall');
      cap = true;
    }
  }
  const last = rings[rings.length - 1];
  if (!toBase) {
    const minZ = Math.min(...last.map((p) => p[2]));
    if (minZ < 0.5) throw new Error(`${label}: il foro cieco esce dalla base (fondo a z=${minZ.toFixed(2)} mm); riduci "depth"`);
  } else if (rings.slice(0, -1).some((r) => r.some((p) => p[2] < 0.5))) {
    throw new Error(`${label}: geometria del foro sotto la base`);
  }

  // Fasce: (A_i, B_{i+1}, B_i) e (A_i, A_{i+1}, B_{i+1}) danno normali verso l'asse/fuori dal solido.
  const patches = [];
  for (let k = 0; k + 1 < rings.length; k++) {
    const A = rings[k], B = rings[k + 1];
    const pos = [...A, ...B];
    const tris = [];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      tris.push([i, N + j, N + i]);
      tris.push([i, j, N + j]);
    }
    patches.push({ name: `${label}:${kinds[k]}${k}`, positions: pos, triangles: tris, shading: kinds[k] === 'flat' ? 'flat' : 'smooth' });
  }
  if (cap) {
    const c = [0, 0, 0];
    for (const p of last) { c[0] += p[0] / N; c[1] += p[1] / N; c[2] += p[2] / N; }
    const tris = [];
    for (let i = 0; i < N; i++) tris.push([N, i, (i + 1) % N]);
    patches.push({ name: `${label}:cap`, positions: [...last, c], triangles: tris, shading: 'flat' });
  }
  return { rim, baseRing: toBase ? last : null, patches };
}

