#!/usr/bin/env node
// Uso: node src/cli.js <spec.json | cartella> [...] [--no-preview] [--only-missing]
import fs from 'node:fs';
import path from 'node:path';
import { loadSpec } from './spec.js';
import { buildOrganic } from './organic.js';
import { buildFaceted } from './faceted.js';
import { assemble } from './mesh.js';
import { writeGlb, readGlb } from './glb.js';
import { verifyGlb } from './verify.js';
import { renderPreviews } from './preview.js';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const inputs = args.filter((a) => !a.startsWith('--'));
if (!inputs.length || flags.has('--help')) {
  console.log('Uso: node src/cli.js <file.spec.json | cartella> [...] [--no-preview] [--only-missing]\n'
    + '  Per ogni <nome>.spec.json scrive accanto <nome>.glb, PREV_<nome>.png e VIEW_<nome>_<vista>.png.\n'
    + '  Una cartella viene esplorata ricorsivamente alla ricerca di *.spec.json.');
  process.exit(inputs.length ? 0 : 1);
}

const findSpecs = (p) => {
  const st = fs.statSync(p);
  if (st.isFile()) return [path.resolve(p)];
  return fs.readdirSync(p, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((d) => (d.isDirectory() ? findSpecs(path.join(p, d.name)) : d.name.endsWith('.spec.json') ? [path.resolve(p, d.name)] : []));
};

export function generate(specFile) {
  const spec = loadSpec(specFile);
  const name = path.basename(specFile).replace(/\.spec\.json$/, '');
  const dir = path.dirname(specFile);
  const built = spec.shape.kind === 'organic' ? buildOrganic(spec) : buildFaceted(spec);
  const mesh = assemble(built.patches, spec.scale / 1000);
  const glb = writeGlb(mesh, { name, color: spec.color, roughness: spec.roughness ?? 0.85, extras: { units: 'meters', spec: `${name}.spec.json`, scale: spec.scale } });
  const report = verifyGlb(readGlb(glb), spec);
  const out = path.join(dir, `${name}.glb`);
  const rejected = path.join(dir, `${name}.rejected.glb`);
  if (report.ok) { fs.writeFileSync(out, glb); if (fs.existsSync(rejected)) fs.rmSync(rejected); }
  else { fs.writeFileSync(rejected, glb); if (fs.existsSync(out)) fs.rmSync(out); }
  return { name, dir, spec, out, report, info: built.info };
}

let failed = 0;
const jobs = [];
for (const specFile of inputs.flatMap(findSpecs)) {
  const name = path.basename(specFile).replace(/\.spec\.json$/, '');
  if (flags.has('--only-missing') && fs.existsSync(path.join(path.dirname(specFile), `${name}.glb`))) { console.log(`- ${name}: GLB già presente, saltato`); continue; }
  const t0 = Date.now();
  try {
    const r = generate(specFile);
    const st = r.report.stats;
    if (!r.report.ok) {
      failed++;
      console.error(`✗ ${name}: VERIFICA FALLITA (modello salvato come ${name}.rejected.glb)\n${r.report.errors.map((e) => `    - ${e}`).join('\n')}`);
      continue;
    }
    console.log(`✓ ${name}: ${st.triangles} triangoli, ${st.weldedVertices} vertici, ${st.sizeMM.join(' x ')} mm, volume ${st.volumeCm3} cm³ (${Date.now() - t0} ms)`);
    if (!flags.has('--no-preview')) {
      const outputs = Object.entries(r.spec.views).map(([k, view]) => ({ view, file: path.join(r.dir, k === 'preview' ? `PREV_${name}.png` : `VIEW_${name}_${k}.png`) }));
      jobs.push({ glb: r.out, outputs });
    }
  } catch (e) {
    failed++;
    console.error(`✗ ${name}: ${e.message}`);
    if (process.env.DEBUG) console.error(e.stack);
  }
}
if (jobs.length) {
  try { await renderPreviews(jobs); console.log(`anteprime scritte per ${jobs.length} modelli`); } catch (e) { failed++; console.error(`✗ anteprime: ${e.message}`); }
}
process.exit(failed ? 1 : 0);
