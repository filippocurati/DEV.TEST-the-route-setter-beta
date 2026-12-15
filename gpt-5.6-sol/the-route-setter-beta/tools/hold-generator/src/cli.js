#!/usr/bin/env node
// Uso: node src/cli.js <spec.json | cartella> [...] [--no-preview] [--only-missing]
import fs from 'node:fs';
import path from 'node:path';
import { findSpecs, generate, previewOutputs, specName } from './generate.js';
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

let failed = 0;
const jobs = [];
for (const specFile of inputs.flatMap(findSpecs)) {
  const name = specName(specFile);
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
    if (!flags.has('--no-preview')) jobs.push({ glb: r.out, outputs: previewOutputs(r) });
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
