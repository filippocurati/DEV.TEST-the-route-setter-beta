/**
 * GLB sintetici di colore e misure noti per i test E2E dell'anagrafica prese.
 *
 * Ogni modello e un parallelepipedo con normali per faccia, un solo materiale PBR con
 * `baseColorFactor` ricavato dal colore sRGB indicato e nessuna texture ne vertex color: il colore
 * rilevato dal frontend (media d'albedo) coincide quindi con il colore scelto e le misure del
 * bounding box sono esattamente quelle indicate. Il modello poggia sul piano z = 0 come le prese
 * reali (z = sporgenza dalla parete). I byte sono generati in memoria e passati a Playwright
 * (`setInputFiles` con buffer o multipart), senza file temporanei e senza dipendere dai set demo.
 */

import { fileSystem } from './nodeFs';

/** Descrizione di un GLB sintetico. */
export interface BoxGlbSpec {
  /** Nome del file proposto all'interfaccia (es. `presa-gialla.glb`). */
  readonly fileName: string;
  /** Colore sRGB `#RRGGBB` del materiale. */
  readonly color: string;
  /** Larghezza (X), altezza (Y) e profondita (Z) in millimetri. */
  readonly widthMm: number;
  readonly heightMm: number;
  readonly depthMm: number;
}

/** File pronto per `setInputFiles` o per un campo multipart (`buffer` e un Buffer di Node). */
export interface GlbFile {
  readonly name: string;
  readonly mimeType: string;
  readonly buffer: Uint8Array;
}

/** Buffer di Node, richiesto da Playwright per i file in memoria (il progetto non include i tipi di Node). */
const NodeBuffer = (globalThis as unknown as { Buffer: { from(data: Uint8Array): Uint8Array } }).Buffer;

/** Converte un canale sRGB 0..255 nello spazio lineare usato da `baseColorFactor`. */
function srgbChannelToLinear(value: number): number {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

/** Fattore colore lineare RGBA di un colore `#RRGGBB`. */
function baseColorFactor(hex: string): [number, number, number, number] {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`Colore non valido: ${hex}`);
  return [
    srgbChannelToLinear(parseInt(match[1], 16)),
    srgbChannelToLinear(parseInt(match[2], 16)),
    srgbChannelToLinear(parseInt(match[3], 16)),
    1,
  ];
}

/** Allinea una lunghezza a 4 byte, come richiesto dai chunk GLB. */
function padded(length: number): number {
  return Math.ceil(length / 4) * 4;
}

/** Costruisce i byte di un GLB 2.0 con un parallelepipedo del colore e delle misure indicati. */
export function boxGlb(spec: BoxGlbSpec): GlbFile {
  const x = spec.widthMm / 2000;
  const y = spec.heightMm / 2000;
  const z = spec.depthMm / 1000;
  // Sei facce, quattro vertici ciascuna (normali per faccia), triangoli in senso antiorario.
  const faces: Array<{ normal: [number, number, number]; corners: Array<[number, number, number]> }> = [
    { normal: [0, 0, 1], corners: [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]] },
    { normal: [0, 0, -1], corners: [[x, -y, 0], [-x, -y, 0], [-x, y, 0], [x, y, 0]] },
    { normal: [1, 0, 0], corners: [[x, -y, z], [x, -y, 0], [x, y, 0], [x, y, z]] },
    { normal: [-1, 0, 0], corners: [[-x, -y, 0], [-x, -y, z], [-x, y, z], [-x, y, 0]] },
    { normal: [0, 1, 0], corners: [[-x, y, z], [x, y, z], [x, y, 0], [-x, y, 0]] },
    { normal: [0, -1, 0], corners: [[-x, -y, 0], [x, -y, 0], [x, -y, z], [-x, -y, z]] },
  ];
  const positions = new Float32Array(faces.flatMap(face => face.corners.flat()));
  const normals = new Float32Array(faces.flatMap(face => face.corners.flatMap(() => face.normal)));
  const indices = new Uint16Array(faces.flatMap((_, face) => [0, 1, 2, 0, 2, 3].map(corner => face * 4 + corner)));

  const positionBytes = positions.byteLength;
  const normalBytes = normals.byteLength;
  const indexBytes = indices.byteLength;
  const binLength = padded(positionBytes + normalBytes + indexBytes);

  const json = {
    asset: { version: '2.0', generator: 'TheRouteSetter E2E fixture' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: spec.fileName.replace(/\.glb$/i, '') }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{
      name: 'materiale',
      pbrMetallicRoughness: { baseColorFactor: baseColorFactor(spec.color), metallicFactor: 0, roughnessFactor: 0.8 },
    }],
    buffers: [{ byteLength: binLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positionBytes, target: 34962 },
      { buffer: 0, byteOffset: positionBytes, byteLength: normalBytes, target: 34962 },
      { buffer: 0, byteOffset: positionBytes + normalBytes, byteLength: indexBytes, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-x, -y, 0], max: [x, y, z] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: 36, type: 'SCALAR' },
    ],
  };
  const jsonText = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = padded(jsonText.length);

  // Intestazione (12) + chunk JSON (8 + dati, riempito con spazi) + chunk BIN (8 + dati, riempito con zeri).
  const bytes = new Uint8Array(12 + 8 + jsonLength + 8 + binLength);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true); // "glTF"
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.length, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true); // "JSON"
  bytes.fill(0x20, 20, 20 + jsonLength);
  bytes.set(jsonText, 20);
  const binStart = 20 + jsonLength;
  view.setUint32(binStart, binLength, true);
  view.setUint32(binStart + 4, 0x004e4942, true); // "BIN\0"
  const data = binStart + 8;
  bytes.set(new Uint8Array(positions.buffer), data);
  bytes.set(new Uint8Array(normals.buffer), data + positionBytes);
  bytes.set(new Uint8Array(indices.buffer), data + positionBytes + normalBytes);

  return { name: spec.fileName, mimeType: 'model/gltf-binary', buffer: NodeBuffer.from(bytes) };
}

/**
 * Modelli usati dai test: una presa gialla (in linea con un set giallo `#F2C200`), una rossa
 * (lontana dal giallo) e una blu, ciascuna con misure diverse e non simmetriche.
 */
export const FIXTURE_MODELS = {
  yellow: { fileName: 'presa-gialla.glb', color: '#F0C010', widthMm: 120, heightMm: 80, depthMm: 40 },
  red: { fileName: 'presa-rossa.glb', color: '#C81E1E', widthMm: 90, heightMm: 60, depthMm: 35 },
  blue: { fileName: 'presa-blu.glb', color: '#2D6FD6', widthMm: 150, heightMm: 110, depthMm: 55 },
} as const satisfies Record<string, BoxGlbSpec>;

export type FixtureModel = keyof typeof FIXTURE_MODELS;

/** GLB di uno dei modelli dei test. */
export function fixtureGlb(model: FixtureModel): GlbFile {
  return boxGlb(FIXTURE_MODELS[model]);
}

/** Ingombro in millimetri di un GLB su disco, dai limiti `min`/`max` dell'attributo POSITION. */
export function glbBoundsMm(path: string): { widthMm: number; heightMm: number; depthMm: number } {
  const bytes = fileSystem.readFileSync(path);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(16, true) !== 0x4e4f534a) throw new Error(`GLB non valido: ${path}`);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true)))) as {
    nodes?: Array<Record<string, unknown>>;
    meshes: Array<{ primitives: Array<{ attributes: { POSITION: number } }> }>;
    accessors: Array<{ min: number[]; max: number[] }>;
  };
  // I limiti degli accessor valgono nello spazio del modello solo se i nodi non hanno trasformazioni.
  if ((json.nodes ?? []).some(node => ['matrix', 'translation', 'rotation', 'scale'].some(key => key in node))) {
    throw new Error(`GLB con trasformazioni di nodo non supportato dal calcolo dei limiti: ${path}`);
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const primitive of json.meshes.flatMap(mesh => mesh.primitives)) {
    const accessor = json.accessors[primitive.attributes.POSITION];
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], accessor.min[axis]);
      max[axis] = Math.max(max[axis], accessor.max[axis]);
    }
  }
  return { widthMm: (max[0] - min[0]) * 1000, heightMm: (max[1] - min[1]) * 1000, depthMm: (max[2] - min[2]) * 1000 };
}
