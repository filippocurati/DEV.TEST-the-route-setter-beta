// Generazione e verifica di un modello da una spec: usata dalla CLI e da build-demo-sets.js.
import fs from 'node:fs';
import path from 'node:path';
import { loadSpec } from './spec.js';
import { buildOrganic } from './organic.js';
import { buildFaceted } from './faceted.js';
import { assemble } from './mesh.js';
import { writeGlb, readGlb } from './glb.js';
import { verifyGlb } from './verify.js';

/** Tutti i file *.spec.json di un file o di una cartella (ricorsiva), in ordine alfabetico. */
export const findSpecs = (p) => {
  const st = fs.statSync(p);
  if (st.isFile()) return [path.resolve(p)];
  return fs.readdirSync(p, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((d) => (d.isDirectory() ? findSpecs(path.join(p, d.name)) : d.name.endsWith('.spec.json') ? [path.resolve(p, d.name)] : []));
};

export const specName = (specFile) => path.basename(specFile).replace(/\.spec\.json$/, '');

/**
 * Costruisce il GLB della spec, lo rilegge e lo verifica. Scrive <nome>.glb (oppure
 * <nome>.rejected.glb se la verifica fallisce) in opts.outDir, predefinito la cartella della spec.
 */
export function generate(specFile, opts = {}) {
  const spec = loadSpec(specFile);
  const name = specName(specFile);
  const dir = opts.outDir ?? path.dirname(specFile);
  const built = spec.shape.kind === 'organic' ? buildOrganic(spec) : buildFaceted(spec);
  const mesh = assemble(built.patches, spec.scale / 1000);
  const glb = writeGlb(mesh, { name, color: spec.color, roughness: spec.roughness ?? 0.85, extras: { units: 'meters', spec: `${name}.spec.json`, scale: spec.scale } });
  const report = verifyGlb(readGlb(glb), spec);
  const out = path.join(dir, `${name}.glb`);
  const rejected = path.join(dir, `${name}.rejected.glb`);
  if (report.ok) { fs.writeFileSync(out, glb); if (fs.existsSync(rejected)) fs.rmSync(rejected); }
  else { fs.writeFileSync(rejected, glb); if (fs.existsSync(out)) fs.rmSync(out); }
  return { name, dir, spec, out, rejected, report, info: built.info };
}

/** Le immagini da renderizzare per un modello generato: PREV_<nome>.png e VIEW_<nome>_<vista>.png. */
export function previewOutputs(r, { onlyPreview = false } = {}) {
  return Object.entries(r.spec.views)
    .filter(([k]) => !onlyPreview || k === 'preview')
    .map(([k, view]) => ({ view, file: path.join(r.dir, k === 'preview' ? `PREV_${r.name}.png` : `VIEW_${r.name}_${k}.png`) }));
}
