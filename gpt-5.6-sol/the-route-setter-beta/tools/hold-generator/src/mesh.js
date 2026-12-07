// Assemblaggio delle patch in un'unica mesh indicizzata (metri), con normali per patch:
// le patch sono separate sugli spigoli vivi, quindi le normali non vengono mediate tra
// superfici diverse (parete/superficie, fondo/parete dei fori, facce dei volumi).
// Dentro una patch "smooth" le normali sono mediate solo tra facce che differiscono
// meno di 65° (auto-smooth): i labbri netti restano spigoli.
import { add3, cross3, dot3, norm3, sub3 } from './geom2d.js';

const SMOOTH_ANGLE_COS = Math.cos((65 * Math.PI) / 180);

export function assemble(patches, scaleToMeters) {
  const positions = [], normals = [], indices = [];
  for (const p of patches) {
    const faceN = p.triangles.map(([a, b, c]) => cross3(sub3(p.positions[b], p.positions[a]), sub3(p.positions[c], p.positions[a])));
    const faceU = faceN.map(norm3);
    let sum = [0, 0, 0];
    faceN.forEach((n) => { sum = add3(sum, n); });
    const flatN = p.normal ? norm3(p.normal) : norm3(sum);
    const incident = p.positions.map(() => []);
    p.triangles.forEach((t, ti) => t.forEach((i) => incident[i].push(ti)));
    const emitted = new Map();
    const emit = (i, n) => {
      const key = `${i}|${n[0].toFixed(4)},${n[1].toFixed(4)},${n[2].toFixed(4)}`;
      if (!emitted.has(key)) {
        emitted.set(key, positions.length / 3);
        const q = p.positions[i];
        positions.push(q[0] * scaleToMeters, q[1] * scaleToMeters, q[2] * scaleToMeters);
        normals.push(n[0], n[1], n[2]);
      }
      return emitted.get(key);
    };
    p.triangles.forEach((t, ti) => {
      for (const i of t) {
        let n = flatN;
        if (p.shading !== 'flat') {
          let acc = [0, 0, 0];
          for (const fj of incident[i]) if (dot3(faceU[fj], faceU[ti]) >= SMOOTH_ANGLE_COS) acc = add3(acc, faceN[fj]);
          n = norm3(acc);
        }
        indices.push(emit(i, n));
      }
    });
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint32Array(indices) };
}
