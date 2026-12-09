// Writer/reader GLB minimale (glTF 2.0 binario), senza dipendenze.
// Scrive solo cio che serve all'app: POSITION, NORMAL, indici uint32, materiale PBR con baseColor.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const pad4 = (n) => (4 - (n % 4)) % 4;

/**
 * Costruisce un GLB.
 * @param {object} model
 * @param {Array<{positions:number[], normals?:number[], indices:number[], color?:number[], name?:string, doubleSided?:boolean}>} model.primitives
 *        geometrie riutilizzabili; `color` = [r,g,b] lineare 0..1.
 * @param {Array<{name?:string, primitives:number[]}>} [model.meshes] default: un mesh con tutte le primitive.
 * @param {Array<{name?:string, mesh?:number, children?:number[], translation?:number[], rotation?:number[], scale?:number[]}>} [model.nodes]
 *        default: un nodo radice col mesh 0. La scena contiene i nodi che non sono figli di altri.
 * @returns {Buffer}
 */
export function buildGlb(model) {
  const chunks = [];
  let byteLength = 0;
  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const materialIndex = new Map();
  const push = (typed, target) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, target });
    chunks.push(bytes, Buffer.alloc(pad4(bytes.length)));
    byteLength += bytes.length + pad4(bytes.length);
    return bufferViews.length - 1;
  };
  const gltfPrimitives = model.primitives.map((prim) => {
    const positions = new Float32Array(prim.positions);
    const indices = new Uint32Array(prim.indices);
    const normals = new Float32Array(prim.normals ?? computeFlatNormalsIndexed(prim.positions, prim.indices));
    if (positions.length % 3 || indices.length % 3 || normals.length !== positions.length) {
      throw new Error(`Primitiva "${prim.name ?? '?'}" non valida.`);
    }
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 1) {
      if (!Number.isFinite(positions[i])) throw new Error('Posizione non finita.');
      min[i % 3] = Math.min(min[i % 3], positions[i]);
      max[i % 3] = Math.max(max[i % 3], positions[i]);
    }
    const attributes = {};
    accessors.push({ bufferView: push(positions, 34962), componentType: 5126, count: positions.length / 3, type: 'VEC3', min, max });
    attributes.POSITION = accessors.length - 1;
    accessors.push({ bufferView: push(normals, 34962), componentType: 5126, count: normals.length / 3, type: 'VEC3' });
    attributes.NORMAL = accessors.length - 1;
    accessors.push({ bufferView: push(indices, 34963), componentType: 5125, count: indices.length, type: 'SCALAR' });
    const color = prim.color ?? [0.6, 0.6, 0.6];
    const key = `${color.map((c) => c.toFixed(4)).join(',')}|${prim.doubleSided ? 1 : 0}`;
    if (!materialIndex.has(key)) {
      materialIndex.set(key, materials.length);
      materials.push({
        name: prim.name ?? `mat${materials.length}`,
        pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: 0, roughnessFactor: 0.85 },
        doubleSided: Boolean(prim.doubleSided),
      });
    }
    return { attributes, indices: accessors.length - 1, mode: 4, material: materialIndex.get(key) };
  });
  const meshes = (model.meshes ?? [{ name: 'mesh', primitives: model.primitives.map((_, i) => i) }])
    .map((mesh) => ({ name: mesh.name, primitives: mesh.primitives.map((i) => gltfPrimitives[i]) }));
  const nodes = (model.nodes ?? [{ name: 'root', mesh: 0 }]).map((node) => ({ ...node }));
  const children = new Set(nodes.flatMap((node) => node.children ?? []));
  const json = {
    asset: { version: '2.0', generator: 'the-route-setter test-walls kit' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i).filter((i) => !children.has(i)) }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength }],
  };
  let jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(pad4(jsonBytes.length), 0x20)]);
  const bin = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBytes.length + 8 + bin.length, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBytes.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bin.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonBytes, binHeader, bin]);
}

/** Scrive il GLB su disco creando le cartelle mancanti. */
export function writeGlb(path, model) {
  mkdirSync(dirname(path), { recursive: true });
  const bytes = buildGlb(model);
  writeFileSync(path, bytes);
  return bytes.length;
}

/**
 * Legge un GLB (anche non prodotto dal kit) e restituisce i triangoli in coordinate mondo.
 * @returns {{json:object, triangles:Float64Array, triangleCount:number, bounds:{min:number[],max:number[],size:number[],center:number[]}}}
 *          `triangles` = 9 numeri per triangolo (ax,ay,az,bx,by,bz,cx,cy,cz).
 */
export function readGlb(path) {
  return parseGlb(readFileSync(path));
}

/** Come readGlb, ma da un Buffer in memoria. */
export function parseGlb(file) {
  if (file.readUInt32LE(0) !== 0x46546c67) throw new Error("Il buffer non e un GLB.");
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString('utf8'));
  const binStart = 20 + jsonLength + 8;
  const bin = file.subarray(binStart, binStart + file.readUInt32LE(20 + jsonLength));
  const componentSize = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
  const typeCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const readAccessor = (index) => {
    const accessor = json.accessors[index];
    const view = json.bufferViews[accessor.bufferView];
    const size = componentSize[accessor.componentType];
    const count = typeCount[accessor.type];
    const stride = view.byteStride ?? size * count;
    const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const out = new Float64Array(accessor.count * count);
    for (let i = 0; i < accessor.count; i += 1) {
      for (let c = 0; c < count; c += 1) {
        const offset = base + i * stride + c * size;
        out[i * count + c] = accessor.componentType === 5126 ? bin.readFloatLE(offset)
          : accessor.componentType === 5125 ? bin.readUInt32LE(offset)
            : accessor.componentType === 5123 ? bin.readUInt16LE(offset)
              : accessor.componentType === 5121 ? bin.readUInt8(offset)
                : accessor.componentType === 5122 ? bin.readInt16LE(offset) : bin.readInt8(offset);
      }
    }
    return out;
  };
  const triangles = [];
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const visit = (nodeIndex, parent) => {
    const node = json.nodes[nodeIndex];
    const world = mat4Multiply(parent, nodeMatrix(node));
    if (node.mesh !== undefined) {
      for (const prim of json.meshes[node.mesh].primitives) {
        if ((prim.mode ?? 4) !== 4) continue;
        const positions = readAccessor(prim.attributes.POSITION);
        const indices = prim.indices !== undefined ? readAccessor(prim.indices) : Float64Array.from({ length: positions.length / 3 }, (_, i) => i);
        for (let i = 0; i + 2 < indices.length; i += 3) {
          for (let k = 0; k < 3; k += 1) {
            const v = indices[i + k] * 3;
            const p = mat4Apply(world, [positions[v], positions[v + 1], positions[v + 2]]);
            triangles.push(...p);
            for (let c = 0; c < 3; c += 1) { min[c] = Math.min(min[c], p[c]); max[c] = Math.max(max[c], p[c]); }
          }
        }
      }
    }
    (node.children ?? []).forEach((child) => visit(child, world));
  };
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  (json.scenes?.[json.scene ?? 0]?.nodes ?? []).forEach((root) => visit(root, identity));
  const size = max.map((value, i) => value - min[i]);
  return {
    json,
    triangles: Float64Array.from(triangles),
    triangleCount: triangles.length / 9,
    bounds: { min, max, size, center: min.map((value, i) => (value + max[i]) / 2) },
  };
}

/** Normali piatte per vertice (media non pesata delle facce incidenti: usare vertici non condivisi per il flat shading). */
export function computeFlatNormalsIndexed(positions, indices) {
  const normals = new Array(positions.length).fill(0);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const v of [a, b, c]) { normals[v] += n[0]; normals[v + 1] += n[1]; normals[v + 2] += n[2]; }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= length; normals[i + 1] /= length; normals[i + 2] /= length;
  }
  return normals;
}

function nodeMatrix(node) {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, (2 * (x * y + z * w)) * sx, (2 * (x * z - y * w)) * sx, 0,
    (2 * (x * y - z * w)) * sy, (1 - 2 * (x * x + z * z)) * sy, (2 * (y * z + x * w)) * sy, 0,
    (2 * (x * z + y * w)) * sz, (2 * (y * z - x * w)) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

// Matrici column-major come in glTF.
function mat4Multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) {
    for (let k = 0; k < 4; k += 1) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  }
  return out;
}

function mat4Apply(m, [x, y, z]) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}
