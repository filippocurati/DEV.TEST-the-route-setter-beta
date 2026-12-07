// Lettura e validazione della spec, con i valori predefiniti.
import fs from 'node:fs';
import { resolveHole } from './holes.js';

export const DEFAULT_VIEWS = {
  // anteprima di catalogo: frontale, leggermente dall'alto e di lato
  preview: { azimuth: 25, elevation: 28, roll: 0, fov: 30 },
};

export function loadSpec(file) {
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`spec non leggibile: ${e.message}`); }
  return normalizeSpec(raw);
}

export function normalizeSpec(raw) {
  const spec = { ...raw };
  const fail = (m) => { throw new Error(`spec: ${m}`); };
  if (!spec.shape || !['organic', 'faceted'].includes(spec.shape.kind)) fail('shape.kind deve essere "organic" o "faceted"');
  const sz = spec.size || fail('manca "size" { x, y, z } in mm');
  for (const k of ['x', 'y', 'z']) if (!(typeof sz[k] === 'number' && sz[k] > 0)) fail(`size.${k} deve essere un numero > 0 (mm)`);
  spec.scale = spec.scale ?? 1;
  if (!(spec.scale > 0)) fail('scale deve essere > 0');
  if (typeof spec.color !== 'string') fail('color deve essere "#RRGGBB"');
  spec.maxTriangles = spec.maxTriangles ?? 30000;
  spec.targetTriangles = spec.targetTriangles ?? 22000;
  if (spec.targetTriangles > spec.maxTriangles) fail('targetTriangles non può superare maxTriangles');
  spec.holes = (spec.holes || []).map((h, i) => resolveHole(h, i));
  spec.views = { ...DEFAULT_VIEWS, ...(spec.views || {}) };
  return spec;
}
