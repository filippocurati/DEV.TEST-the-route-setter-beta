// Scrittura/lettura GLB minimale: una mesh, una primitiva, un materiale, nessuna texture.
const pad4 = (n) => (n + 3) & ~3;

/** sRGB (0..1) -> lineare, perché baseColorFactor in glTF è lineare. */
export function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }

export function hexToLinearRGB(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`colore "${hex}" non valido: usa il formato #RRGGBB`);
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => srgbToLinear(c / 255));
}

export function writeGlb({ positions, normals, indices }, { name, color, roughness = 0.85, extras = {} }) {
  const n = positions.length / 3;
  const colors = new Uint8Array(n * 4).fill(255);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = positions[3 * i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  const chunks = [Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength), Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength), Buffer.from(normals.buffer, normals.byteOffset, normals.byteLength), Buffer.from(colors.buffer)];
  const views = []; let offset = 0;
  const parts = [];
  chunks.forEach((c, i) => {
    views.push({ buffer: 0, byteOffset: offset, byteLength: c.length, target: i === 0 ? 34963 : 34962 });
    parts.push(c); const padded = pad4(c.length); if (padded > c.length) parts.push(Buffer.alloc(padded - c.length)); offset += padded;
  });
  const bin = Buffer.concat(parts);
  const gltf = {
    asset: { version: '2.0', generator: 'the-route-setter hold-generator' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 1, NORMAL: 2, COLOR_0: 3 }, indices: 0, material: 0, mode: 4 }], extras }],
    materials: [{ name: `${name}-material`, pbrMetallicRoughness: { baseColorFactor: [...hexToLinearRGB(color), 1], metallicFactor: 0, roughnessFactor: roughness }, doubleSided: false }],
    accessors: [
      { bufferView: 0, componentType: 5125, count: indices.length, type: 'SCALAR', min: [0], max: [n - 1] },
      { bufferView: 1, componentType: 5126, count: n, type: 'VEC3', min, max },
      { bufferView: 2, componentType: 5126, count: n, type: 'VEC3' },
      { bufferView: 3, componentType: 5121, normalized: true, count: n, type: 'VEC4' },
    ],
    bufferViews: views,
    buffers: [{ byteLength: bin.length }],
  };
  let json = Buffer.from(JSON.stringify(gltf), 'utf8');
  json = Buffer.concat([json, Buffer.alloc(pad4(json.length) - json.length, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jh, json, bh, bin]);
}

/** Lettura del GLB appena scritto, per la verifica indipendente. */
export function readGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('file non GLB');
  const jl = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.slice(20, 20 + jl).toString('utf8'));
  const binStart = 20 + jl + 8;
  const acc = (i, Ctor, comps) => {
    const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView];
    const start = binStart + (v.byteOffset || 0) + (a.byteOffset || 0);
    const copy = Buffer.from(buf.slice(start, start + a.count * comps * Ctor.BYTES_PER_ELEMENT));
    return new Ctor(copy.buffer, copy.byteOffset, a.count * comps);
  };
  const prim = gltf.meshes[0].primitives[0];
  return {
    gltf,
    positions: acc(prim.attributes.POSITION, Float32Array, 3),
    normals: acc(prim.attributes.NORMAL, Float32Array, 3),
    indices: acc(prim.indices, Uint32Array, 1),
  };
}
