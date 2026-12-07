// Verifica del GLB scritto: rilegge il file e controlla i vincoli richiesti dall'applicazione.
export function verifyGlb(parsed, spec) {
  const errors = [], warnings = [];
  const { gltf, positions: P, normals: N, indices: I } = parsed;
  const s = spec.scale / 1000; // mm -> m

  // struttura
  if (gltf.meshes?.length !== 1 || gltf.meshes[0].primitives.length !== 1) errors.push('il GLB deve avere una sola mesh con una sola primitiva');
  if (gltf.materials?.length !== 1) errors.push('il GLB deve avere un solo materiale');
  if (gltf.textures?.length || gltf.images?.length) errors.push('il GLB non deve contenere texture');
  const attrs = Object.keys(gltf.meshes[0].primitives[0].attributes).sort().join(',');
  if (attrs !== 'COLOR_0,NORMAL,POSITION') errors.push(`attributi attesi POSITION, NORMAL, COLOR_0 (trovati ${attrs})`);
  for (const node of gltf.nodes) if (node.matrix || node.translation || node.rotation || node.scale) errors.push(`il nodo "${node.name}" ha una trasformazione: i vertici devono essere già in metri`);

  // triangoli
  const triCount = I.length / 3;
  if (triCount > spec.maxTriangles) errors.push(`troppi triangoli: ${triCount} > limite ${spec.maxTriangles}`);
  for (let i = 0; i < I.length; i++) if (I[i] >= P.length / 3) { errors.push('indice fuori intervallo'); break; }

  // ingombro
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i + k]); max[k] = Math.max(max[k], P[i + k]); }
  if (Math.abs(min[2]) > 1e-6) errors.push(`la quota minima è ${(min[2] * 1000).toFixed(4)} mm invece di 0`);
  const want = [spec.size.x * s, spec.size.y * s, spec.size.z * s];
  const got = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  ['X', 'Y', 'Z'].forEach((ax, k) => {
    const tol = Math.max(0.2e-3 * spec.scale, want[k] * 0.005);
    if (Math.abs(got[k] - want[k]) > tol) errors.push(`dimensione ${ax} = ${(got[k] * 1000).toFixed(2)} mm, attesa ${(want[k] * 1000).toFixed(2)} mm (size × scale)`);
  });
  // origine al centro dell'ingombro della base
  const bmin = [Infinity, Infinity], bmax = [-Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) if (P[i + 2] <= min[2] + 1e-6) { bmin[0] = Math.min(bmin[0], P[i]); bmin[1] = Math.min(bmin[1], P[i + 1]); bmax[0] = Math.max(bmax[0], P[i]); bmax[1] = Math.max(bmax[1], P[i + 1]); }
  const bc = [(bmin[0] + bmax[0]) / 2, (bmin[1] + bmax[1]) / 2];
  if (Math.hypot(bc[0], bc[1]) > 0.1e-3 * spec.scale) errors.push(`l'origine non è al centro della base: centro base a (${(bc[0] * 1000).toFixed(2)}, ${(bc[1] * 1000).toFixed(2)}) mm`);

  // saldatura per posizione (float32 esatti) e controllo di chiusura
  const id = new Map(); const wid = new Uint32Array(P.length / 3);
  for (let i = 0; i < P.length / 3; i++) {
    const key = `${P[3 * i]},${P[3 * i + 1]},${P[3 * i + 2]}`;
    if (!id.has(key)) id.set(key, id.size);
    wid[i] = id.get(key);
  }
  const edges = new Map();
  let degenerate = 0, volume = 0, badNormals = 0, minArea = Infinity;
  for (let t = 0; t < triCount; t++) {
    const a = I[3 * t], b = I[3 * t + 1], c = I[3 * t + 2];
    const A = [P[3 * a], P[3 * a + 1], P[3 * a + 2]], B = [P[3 * b], P[3 * b + 1], P[3 * b + 2]], C = [P[3 * c], P[3 * c + 1], P[3 * c + 2]];
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const area = Math.hypot(...n) / 2;
    minArea = Math.min(minArea, area);
    if (area < 1e-11 || wid[a] === wid[b] || wid[b] === wid[c] || wid[a] === wid[c]) degenerate++;
    volume += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    const nl = Math.hypot(...n) || 1;
    for (const k of [a, b, c]) if ((N[3 * k] * n[0] + N[3 * k + 1] * n[1] + N[3 * k + 2] * n[2]) / nl < -0.3) { badNormals++; break; }
    for (const [p, q] of [[wid[a], wid[b]], [wid[b], wid[c]], [wid[c], wid[a]]]) {
      const key = p < q ? `${p},${q}` : `${q},${p}`;
      const e = edges.get(key) || [0, 0];
      e[p < q ? 0 : 1]++;
      edges.set(key, e);
    }
  }
  let open = 0, nonManifold = 0, flipped = 0;
  for (const [f, r] of edges.values()) {
    if (f + r === 1) open++; else if (f + r > 2) nonManifold++; else if (f !== 1 || r !== 1) flipped++;
  }
  if (open) errors.push(`mesh non chiusa: ${open} spigoli di bordo`);
  if (nonManifold) errors.push(`mesh non manifold: ${nonManifold} spigoli condivisi da più di due triangoli`);
  if (flipped) errors.push(`orientamento incoerente: ${flipped} spigoli con triangoli adiacenti di verso opposto`);
  if (degenerate) errors.push(`${degenerate} triangoli degeneri (area nulla o vertici coincidenti)`);
  if (!(volume > 0)) errors.push(`volume con segno non positivo (${volume}): normali rivolte verso l'interno`);
  if (badNormals) errors.push(`${badNormals} triangoli con normali di vertice opposte alla faccia`);
  return {
    ok: errors.length === 0, errors, warnings,
    stats: {
      triangles: triCount, vertices: P.length / 3, weldedVertices: id.size,
      sizeMM: got.map((g) => +(g * 1000).toFixed(2)), volumeCm3: +(volume * 1e6).toFixed(1), minTriangleAreaMM2: +(minArea * 1e6).toExponential(2),
    },
  };
}
