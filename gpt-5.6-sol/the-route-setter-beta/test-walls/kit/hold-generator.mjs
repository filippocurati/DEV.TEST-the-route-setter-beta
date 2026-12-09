// Generatore procedurale SEEDED di prese di test (stesso seed -> stessi file, byte per byte).
//
// Convenzioni dell'app rispettate da tutte le prese:
//  - metri, pivot nell'origine, retro piatto sul piano z=0, la presa sporge verso +Z;
//  - l'app allinea il +Z locale alla normale della parete e mette l'origine sul punto di contatto;
//  - il collider e il convex hull di TUTTI i vertici (trasformazioni dei nodi incluse).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { buildGlb, parseGlb } from './glb.mjs';
import { createRng, hexToLinear, roundVec } from './util.mjs';

export const MAX_HOLDS_PER_ROOT = 20;
/** Tipi disponibili; quelli `hard` sono casi difficili ma legittimi. */
export const HOLD_TYPES = {
  jug: { hard: false, note: 'maniglia con bordo rientrante (non convessa), 12-18 cm' },
  crimp: { hard: false, note: 'tacca con bordo netto profondo 2-6 cm' },
  sloper: { hard: false, note: 'svaso a cupola 14-22 cm' },
  pinch: { hard: false, note: 'pinza allungata 20-28 cm' },
  pocket: { hard: false, note: 'cupola con buco (non convessa)' },
  foot: { hard: false, note: 'piede piccolo 2-4 cm' },
  macro: { hard: false, note: 'macro/volume-presa sfaccettato 30-60 cm' },
  blob: { hard: false, note: 'forma irregolare con rumore' },
  rail: { hard: false, note: 'listello lungo 35-50 cm' },
  flat: { hard: true, note: 'molto piatta: 4-6 mm di spessore' },
  horn: { hard: true, note: 'molto sporgente e inclinata: 16-20 cm su base di 7 cm' },
  dual: { hard: true, note: 'due lobi staccati: piu nodi con scala 0.001 (mm), traslazione e rotazione; mesh istanziato' },
  duotex: { hard: true, note: 'un mesh con due primitive e due materiali' },
};
const COLORS = ['#e2452f', '#f0a020', '#f2d024', '#3fae49', '#2a8fd6', '#7a4fd0', '#e0569a', '#f4f1e8', '#30343a', '#19b5a5'];

/**
 * Genera le prese nella root asset: `<root>/holds/Hold<n>/<tipo>-<n>.glb` + `PREV_<tipo>-<n>.png`
 * e l'indice `<root>/holds-meta.json`.
 *
 * @param {string} root root asset assoluta (contiene `main-wall` e `holds`)
 * @param {object} [options]
 * @param {number|string} [options.seed=1]
 * @param {Array<string|{type:string, seed?:number|string, color?:string}>} [options.types] elenco esplicito;
 *        default: `count` prese ciclando su tutti i tipi.
 * @param {number} [options.count=8]
 * @param {boolean} [options.previews=true]
 * @returns {Array<{id:string, type:string, hard:boolean, file:string, size:number[], min:number[], max:number[], triangles:number, color:string}>}
 */
export function generateHolds(root, options = {}) {
  const names = Object.keys(HOLD_TYPES);
  const requested = (options.types ?? Array.from({ length: options.count ?? 8 }, (_, i) => names[i % names.length]))
    .map((item) => (typeof item === 'string' ? { type: item } : item));
  if (requested.length > MAX_HOLDS_PER_ROOT) throw new Error(`Massimo ${MAX_HOLDS_PER_ROOT} prese per root.`);
  const holdsDir = join(root, 'holds');
  mkdirSync(holdsDir, { recursive: true });
  const result = requested.map((item, index) => {
    const number = index + 1;
    const hold = createHold(item.type, item.seed ?? `${options.seed ?? 1}:${number}:${item.type}`, item.color);
    const directory = join(holdsDir, `Hold${number}`);
    const fileName = `${item.type}-${number}.glb`;
    mkdirSync(directory, { recursive: true });
    // Rimuove GLB/preview di una generazione precedente con altro nome; il collider.json resta (il backend lo rigenera se l'hash cambia).
    for (const existing of readdirSync(directory)) {
      if ((existing.toLowerCase().endsWith('.glb') && existing !== fileName) || existing.startsWith('PREV_')) rmSync(join(directory, existing));
    }
    const path = join(directory, fileName);
    if (!existsSync(path) || !readFileSync(path).equals(hold.glb)) writeFileSync(path, hold.glb);
    const parsed = parseGlb(hold.glb);
    if (options.previews ?? true) writeFileSync(join(directory, `PREV_${item.type}-${number}.png`), renderPreview(parsed, hold.color));
    return {
      id: `Hold${number}`,
      type: item.type,
      hard: HOLD_TYPES[item.type].hard,
      note: HOLD_TYPES[item.type].note,
      file: `holds/Hold${number}/${fileName}`,
      size: roundVec(parsed.bounds.size),
      min: roundVec(parsed.bounds.min),
      max: roundVec(parsed.bounds.max),
      triangles: parsed.triangleCount,
      color: hold.color,
    };
  });
  for (const existing of readdirSync(holdsDir)) {
    const match = /^Hold(\d+)$/.exec(existing);
    if (match && Number(match[1]) > requested.length) rmSync(join(holdsDir, existing), { recursive: true, force: true });
  }
  writeFileSync(join(root, 'holds-meta.json'), `${JSON.stringify({ seed: options.seed ?? 1, holds: result }, null, 2)}\n`);
  return result;
}

/** Rilegge l'indice scritto da generateHolds. */
export function loadHolds(root) {
  return JSON.parse(readFileSync(join(root, 'holds-meta.json'), 'utf8')).holds;
}

/** Costruisce in memoria una presa: `{ glb: Buffer, color }`. */
export function createHold(type, seed = 1, colorOverride) {
  if (!HOLD_TYPES[type]) throw new Error(`Tipo di presa sconosciuto: ${type}. Disponibili: ${Object.keys(HOLD_TYPES).join(', ')}`);
  const rng = createRng(String(seed));
  const color = colorOverride ?? rng.pick(COLORS);
  const linear = hexToLinear(color);
  const single = (mesh) => ({ primitives: [{ ...mesh, color: linear, name: type }] });
  let model;
  switch (type) {
    case 'jug': {
      const [w, hy, d] = [rng.range(0.12, 0.18), rng.range(0.035, 0.05), rng.range(0.05, 0.07)];
      model = single(extrude({
        profile: [[-hy, 0], [hy, 0], [hy, 0.25 * d], [0.35 * hy, 0.4 * d], [0.55 * hy, 0.85 * d], [0.45 * hy, d], [-0.3 * hy, 0.9 * d], [-hy, 0.3 * d]],
        sections: [[-w / 2, 0.55], [-w / 4, 0.9], [0, 1], [w / 4, 0.9], [w / 2, 0.55]],
      }));
      break;
    }
    case 'crimp':
    case 'rail': {
      const w = type === 'rail' ? rng.range(0.35, 0.5) : rng.range(0.08, 0.14);
      const [hy, d] = [rng.range(0.02, 0.03), rng.range(0.02, 0.06)];
      model = single(extrude({
        profile: [[-hy, 0], [hy, 0], [hy, d], [hy - 0.25 * hy, 0.95 * d], [-hy, 0.15 * d]],
        sections: [[-w / 2, 0.7], [-w * 0.35, 1], [w * 0.35, 1], [w / 2, 0.7]],
      }));
      break;
    }
    case 'sloper': {
      const [rx, ry, h] = [rng.range(0.07, 0.11), rng.range(0.07, 0.11), rng.range(0.04, 0.07)];
      model = single(heightfield({ radius: (t) => ellipse(rx, ry, t), height: (p) => h * (1 - p * p) ** 0.7, segments: 28, rings: 8 }));
      break;
    }
    case 'pinch': {
      const [rx, ry, h] = [rng.range(0.03, 0.04), rng.range(0.1, 0.14), rng.range(0.05, 0.07)];
      model = single(heightfield({ radius: (t) => ellipse(rx, ry, t), height: (p) => h * (1 - p ** 4) ** 0.5, segments: 28, rings: 8 }));
      break;
    }
    case 'pocket': {
      const [r, h] = [rng.range(0.07, 0.09), rng.range(0.045, 0.055)];
      const [px, py, pr, pd] = [rng.range(-0.01, 0.01), r * 0.3, rng.range(0.018, 0.024), rng.range(0.03, 0.04)];
      model = single(heightfield({
        radius: () => r,
        height: (p, t, x, y) => h * (1 - p * p) ** 0.6 - pd * Math.exp(-((x - px) ** 2 + (y - py) ** 2) / (pr * pr)),
        segments: 36,
        rings: 14,
      }));
      break;
    }
    case 'foot': {
      const [r, h] = [rng.range(0.01, 0.02), rng.range(0.008, 0.015)];
      model = single(heightfield({ radius: () => r, height: (p) => h * (1 - p * p) ** 0.6, segments: 14, rings: 4 }));
      break;
    }
    case 'macro': {
      const [rx, ry, h] = [rng.range(0.15, 0.3), rng.range(0.15, 0.3), rng.range(0.1, 0.18)];
      const sides = rng.int(5, 7);
      model = single(flatShade(heightfield({
        radius: (t) => ellipse(rx, ry, t), height: (p) => h * (1 - p), segments: sides, rings: 2,
        shear: [rng.range(-0.4, 0.4), rng.range(-0.4, 0.4)],
      })));
      break;
    }
    case 'blob': {
      const r0 = rng.range(0.05, 0.09);
      const h = rng.range(0.03, 0.06);
      const waves = [2, 3, 5].map((k) => [k, rng.range(0.04, 0.16), rng.range(0, Math.PI * 2)]);
      const bumps = [3, 4, 7].map((k) => [k, rng.range(0.05, 0.2), rng.range(0, Math.PI * 2)]);
      model = single(heightfield({
        radius: (t) => r0 * (1 + waves.reduce((sum, [k, a, f]) => sum + a * Math.cos(k * t + f), 0)),
        height: (p, t) => h * (1 - p * p) ** 0.6 * (1 + (1 - p) * bumps.reduce((sum, [k, a, f]) => sum + a * Math.cos(k * t + f + 4 * p), 0)),
        segments: 40,
        rings: 10,
      }));
      break;
    }
    case 'flat': {
      const [r, h] = [rng.range(0.05, 0.07), rng.range(0.004, 0.006)];
      model = single(heightfield({ radius: (t) => ellipse(r, r * 0.8, t), height: (p) => h * (1 - p ** 8), segments: 24, rings: 5 }));
      break;
    }
    case 'horn': {
      const [r, h] = [rng.range(0.03, 0.04), rng.range(0.16, 0.2)];
      model = single(heightfield({
        radius: () => r, height: (p) => h * (1 - p ** 1.5), segments: 20, rings: 10, shear: [0, rng.range(0.25, 0.4)],
      }));
      break;
    }
    case 'dual': {
      // Geometria in millimetri; il nodo radice applica scala 0.001 e i due figli istanziano lo stesso mesh.
      const [r, h, gap] = [rng.range(35, 50), rng.range(30, 45), rng.range(55, 75)];
      const lobe = heightfield({ radius: (t) => ellipse(r, r * 0.75, t), height: (p) => h * (1 - p * p) ** 0.6, segments: 24, rings: 6 });
      const angle = rng.range(0.3, 1.2);
      model = {
        primitives: [{ ...lobe, color: linear, name: 'lobe' }],
        meshes: [{ name: 'lobe', primitives: [0] }],
        nodes: [
          { name: 'dual-root', scale: [0.001, 0.001, 0.001], children: [1, 2] },
          { name: 'lobe-a', mesh: 0, translation: [-gap, 0, 0], rotation: [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)] },
          { name: 'lobe-b', mesh: 0, translation: [gap, 10, 0], rotation: [0, 0, Math.sin(-angle / 2), Math.cos(-angle / 2)], scale: [0.8, 0.8, 0.8] },
        ],
      };
      break;
    }
    case 'duotex': {
      const [rx, ry, h] = [rng.range(0.06, 0.09), rng.range(0.05, 0.07), rng.range(0.04, 0.055)];
      const rings = 8;
      const mesh = heightfield({ radius: (t) => ellipse(rx, ry, t), height: (p) => h * (1 - p ** 3) ** 0.7, segments: 28, rings });
      const inner = { ...mesh, indices: [] };
      const outer = { ...mesh, indices: [] };
      for (let i = 0; i < mesh.indices.length; i += 3) {
        const triangle = mesh.indices.slice(i, i + 3);
        (mesh.ringOfTriangle[i / 3] < rings / 2 ? inner : outer).indices.push(...triangle);
      }
      model = { primitives: [{ ...compact(inner), color: hexToLinear('#f4f1e8'), name: 'cap' }, { ...compact(outer), color: linear, name: 'body' }] };
      break;
    }
    default: throw new Error(type);
  }
  model.primitives = model.primitives.map(({ positions, normals, indices, color: c, name }) => ({ positions, normals, indices, color: c, name }));
  return { glb: buildGlb(model), color };
}

const ellipse = (rx, ry, t) => (rx * ry) / Math.hypot(ry * Math.cos(t), rx * Math.sin(t));

/**
 * Superficie "a cupola" su un'impronta stellata: anello esterno a z=0, retro piatto chiuso.
 * `radius(theta)` = contorno, `height(rho, theta, x, y)` = quota (rho 0 al centro, 1 al bordo).
 */
function heightfield({ radius, height, segments, rings, shear = [0, 0] }) {
  const positions = [];
  const indices = [];
  const ringOfTriangle = [];
  const z0 = Math.max(0, height(0, 0, 0, 0));
  positions.push(z0 * shear[0], z0 * shear[1], z0);
  for (let i = 1; i <= rings; i += 1) {
    const rho = i / rings;
    for (let j = 0; j < segments; j += 1) {
      const theta = (2 * Math.PI * j) / segments;
      const [x, y] = [radius(theta) * rho * Math.cos(theta), radius(theta) * rho * Math.sin(theta)];
      const z = i === rings ? 0 : Math.max(0, height(rho, theta, x, y));
      positions.push(x + z * shear[0], y + z * shear[1], z);
    }
  }
  const at = (ring, segment) => 1 + (ring - 1) * segments + (segment % segments);
  for (let j = 0; j < segments; j += 1) { indices.push(0, at(1, j), at(1, j + 1)); ringOfTriangle.push(0); }
  for (let i = 1; i < rings; i += 1) for (let j = 0; j < segments; j += 1) {
    indices.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
    ringOfTriangle.push(i, i);
  }
  const normals = smoothNormals(positions, indices);
  // Retro piatto con vertici propri (normale -Z).
  const base = positions.length / 3;
  positions.push(0, 0, 0);
  normals.push(0, 0, -1);
  for (let j = 0; j < segments; j += 1) {
    const source = at(rings, j) * 3;
    positions.push(positions[source], positions[source + 1], 0);
    normals.push(0, 0, -1);
  }
  for (let j = 0; j < segments; j += 1) { indices.push(base, base + 1 + ((j + 1) % segments), base + 1 + j); ringOfTriangle.push(rings); }
  return { positions, normals, indices, ringOfTriangle };
}

/**
 * Estrusione lungo X di un profilo (y,z) CCW visto da +X, con sezioni `[x, scala]` (scala attorno a y=0,z=0)
 * e tappi triangolati; flat shading.
 */
function extrude({ profile, sections }) {
  const positions = [];
  const indices = [];
  const emit = (...points) => {
    const start = positions.length / 3;
    points.forEach((point) => positions.push(...point));
    for (let i = 1; i + 1 < points.length; i += 1) indices.push(start, start + i, start + i + 1);
  };
  const at = ([x, s], [y, z]) => [x, y * s, z * s];
  for (let k = 0; k + 1 < sections.length; k += 1) {
    profile.forEach((point, i) => {
      const next = profile[(i + 1) % profile.length];
      emit(at(sections[k], point), at(sections[k], next), at(sections[k + 1], next), at(sections[k + 1], point));
    });
  }
  for (const [a, b, c] of earClip(profile)) {
    emit(at(sections.at(-1), profile[a]), at(sections.at(-1), profile[b]), at(sections.at(-1), profile[c]));
    emit(at(sections[0], profile[c]), at(sections[0], profile[b]), at(sections[0], profile[a]));
  }
  return { positions, indices };
}

/** Triangolazione ear clipping di un poligono semplice CCW. */
function earClip(polygon) {
  const remaining = polygon.map((_, i) => i);
  const triangles = [];
  const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = 0;
  while (remaining.length > 3 && guard < 1000) {
    guard += 1;
    for (let i = 0; i < remaining.length; i += 1) {
      const [ia, ib, ic] = [remaining[(i + remaining.length - 1) % remaining.length], remaining[i], remaining[(i + 1) % remaining.length]];
      const [a, b, c] = [polygon[ia], polygon[ib], polygon[ic]];
      if (area(a, b, c) <= 1e-12) continue;
      const blocked = remaining.some((index) => index !== ia && index !== ib && index !== ic
        && area(a, b, polygon[index]) >= 0 && area(b, c, polygon[index]) >= 0 && area(c, a, polygon[index]) >= 0);
      if (blocked) continue;
      triangles.push([ia, ib, ic]);
      remaining.splice(i, 1);
      break;
    }
  }
  triangles.push(remaining);
  return triangles;
}

function smoothNormals(positions, indices) {
  const normals = new Array(positions.length).fill(0);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    const u = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]];
    const v = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const vertex of [a, b, c]) { normals[vertex] += n[0]; normals[vertex + 1] += n[1]; normals[vertex + 2] += n[2]; }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l;
  }
  return normals;
}

/** Duplica i vertici per ottenere facce piatte (le normali vengono poi calcolate dal writer). */
function flatShade({ positions, indices }) {
  const flat = [];
  for (const index of indices) flat.push(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]);
  return { positions: flat, indices: flat.map((_, i) => i).slice(0, flat.length / 3) };
}

/** Elimina i vertici non referenziati (serve dopo aver diviso un mesh in piu primitive). */
function compact({ positions, normals, indices }) {
  const map = new Map();
  const out = { positions: [], normals: [], indices: [] };
  for (const index of indices) {
    if (!map.has(index)) {
      map.set(index, out.positions.length / 3);
      out.positions.push(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]);
      out.normals.push(normals[index * 3], normals[index * 3 + 1], normals[index * 3 + 2]);
    }
    out.indices.push(map.get(index));
  }
  return out;
}

/** Preview PNG 192x192: vista frontale da +Z con z-buffer e ombreggiatura Lambert. */
function renderPreview(parsed, hexColor, size = 192) {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hexColor.slice(i, i + 2), 16));
  const pixels = Buffer.alloc(size * size * 3);
  for (let i = 0; i < pixels.length; i += 3) { pixels[i] = 27; pixels[i + 1] = 36; pixels[i + 2] = 32; }
  const depth = new Float64Array(size * size).fill(-Infinity);
  const { min, max, center } = parsed.bounds;
  const extent = Math.max(max[0] - min[0], max[1] - min[1]) * 1.2;
  const toPixel = (x, y) => [((x - center[0]) / extent + 0.5) * size, (0.5 - (y - center[1]) / extent) * size];
  const light = [-0.37, 0.46, 0.8];
  const t = parsed.triangles;
  for (let i = 0; i < t.length; i += 9) {
    const [ax, ay] = toPixel(t[i], t[i + 1]);
    const [bx, by] = toPixel(t[i + 3], t[i + 4]);
    const [cx, cy] = toPixel(t[i + 6], t[i + 7]);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    const u = [t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]];
    const v = [t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const nl = Math.hypot(...n) || 1;
    if (n[2] <= 0) continue;
    const shade = 0.3 + 0.7 * Math.max(0, (n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / nl);
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(size - 1, Math.ceil(Math.max(ay, by, cy))); y += 1) {
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx))); x += 1) {
        const w0 = ((bx - x - 0.5) * (cy - y - 0.5) - (by - y - 0.5) * (cx - x - 0.5)) / area;
        const w1 = ((cx - x - 0.5) * (ay - y - 0.5) - (cy - y - 0.5) * (ax - x - 0.5)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * t[i + 2] + w1 * t[i + 5] + w2 * t[i + 8];
        if (z <= depth[y * size + x]) continue;
        depth[y * size + x] = z;
        pixels[(y * size + x) * 3] = Math.round(r * shade);
        pixels[(y * size + x) * 3 + 1] = Math.round(g * shade);
        pixels[(y * size + x) * 3 + 2] = Math.round(b * shade);
      }
    }
  }
  return encodePng(pixels, size, size);
}

function encodePng(rgb, width, height) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) rgb.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body) >>> 0, body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(8, 8);
  header.writeUInt8(2, 9);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}
