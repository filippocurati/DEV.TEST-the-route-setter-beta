#!/usr/bin/env node
// Costruisce i "Set prese" dimostrativi dalle spec in demo-sets/ e li scrive in <radice app>/hold-sets/.
// Uso: node src/build-demo-sets.js [--out <cartella hold-sets>]
//
// Per ogni set di demo-sets/sets.json genera GLB e anteprima di ogni presa, nell'ordine del manifest,
// e compone la struttura letta dal backend:
//   hold-sets/<setId>/set.json
//   hold-sets/<setId>/holds/Hold<n>/<nome>.glb
//   hold-sets/<setId>/holds/Hold<n>/PREV_<nome>.png
//   hold-sets/<setId>/holds/Hold<n>/hold.json   (anagrafica: name, type, anchoring, color)
// L'ancoraggio di hold.json si ricava dai fori reali della spec, il colore e quello della spec.
// Tutto viene prima costruito in una cartella temporanea; solo se ogni spec supera la verifica
// le cartelle dei set del manifest vengono sostituite. Gli altri set in hold-sets/ non vengono toccati.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, previewOutputs } from './generate.js';
import { renderPreviews } from './preview.js';
import { HOLD_TYPES, anchoringFromHoles } from './catalog-options.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const toolRoot = path.resolve(here, '..');
const demoDir = path.join(toolRoot, 'demo-sets');
const appRoot = path.resolve(toolRoot, '../..');

const args = process.argv.slice(2);
const outArg = args.indexOf('--out');
const outRoot = outArg >= 0 && args[outArg + 1] ? path.resolve(args[outArg + 1]) : path.join(appRoot, 'hold-sets');

const SET_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const COLOR = /^#[0-9A-F]{6}$/;
const HOLD_NAME = /^[a-z0-9][a-z0-9-]*$/;
const HOLDS_PER_SET = 15;
const MAX_NAME = 80; // come HoldSetRules.MaxNameLength del backend
const MAX_DESCRIPTION = 500; // come HoldSetRules.MaxDescriptionLength del backend
const validName = (name) => typeof name === 'string' && name === name.trim() && name.length >= 1 && name.length <= MAX_NAME;

const fail = (msg) => { console.error(`✗ ${msg}`); process.exit(1); };
const writeJson = (file, obj) => fs.writeFileSync(file, `${JSON.stringify(obj, null, 2)}\n`, { encoding: 'utf8' });

// --- manifest
const manifestFile = path.join(demoDir, 'sets.json');
let manifest;
try { manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); } catch (e) { fail(`manifest non leggibile (${manifestFile}): ${e.message}`); }
const sets = manifest.sets || [];
if (!sets.length) fail('il manifest non contiene set');
const problems = [];
const seenIds = new Set();
for (const s of sets) {
  if (!SET_ID.test(s.id || '')) problems.push(`set "${s.id}": id non valido`);
  if (seenIds.has(s.id)) problems.push(`set "${s.id}": id duplicato`);
  seenIds.add(s.id);
  if (!COLOR.test(s.color || '')) problems.push(`set "${s.id}": color deve essere #RRGGBB maiuscolo`);
  if (!validName(s.name)) problems.push(`set "${s.id}": name deve avere 1..${MAX_NAME} caratteri senza spazi iniziali o finali`);
  if (typeof s.description !== 'string' || s.description.length > MAX_DESCRIPTION) problems.push(`set "${s.id}": description deve avere 0..${MAX_DESCRIPTION} caratteri`);
  if (Number.isNaN(Date.parse(s.createdAt)) || !/Z$/.test(s.createdAt || '')) problems.push(`set "${s.id}": createdAt deve essere ISO 8601 UTC`);
  if (!Array.isArray(s.holds) || s.holds.length !== HOLDS_PER_SET) problems.push(`set "${s.id}": servono esattamente ${HOLDS_PER_SET} prese`);
  const listed = new Set();
  for (const hold of s.holds || []) {
    const name = hold?.file;
    if (!HOLD_NAME.test(name || '')) { problems.push(`set "${s.id}": file presa "${name}" non valido`); continue; }
    if (listed.has(name)) problems.push(`set "${s.id}": presa "${name}" ripetuta`);
    listed.add(name);
    if (!validName(hold.name)) problems.push(`${s.id}/${name}: name deve avere 1..${MAX_NAME} caratteri senza spazi iniziali o finali`);
    if (!HOLD_TYPES.includes(hold.type)) problems.push(`${s.id}/${name}: type "${hold.type}" non ammesso (${HOLD_TYPES.join(', ')})`);
    const specFile = path.join(demoDir, s.id, `${name}.spec.json`);
    if (!fs.existsSync(specFile)) { problems.push(`set "${s.id}": manca ${path.relative(toolRoot, specFile)}`); continue; }
    const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
    if (String(spec.color).toUpperCase() !== s.color) problems.push(`${s.id}/${name}: color ${spec.color} diverso dal colore del set ${s.color}`);
    // Anagrafica completa per hold.json: ancoraggio dai fori reali, colore della spec.
    hold.anchoring = anchoringFromHoles(spec.holes);
    hold.color = String(spec.color).toUpperCase();
    if (!hold.anchoring) problems.push(`${s.id}/${name}: nessun foro da cui ricavare l'ancoraggio`);
  }
  const dir = path.join(demoDir, s.id);
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.spec.json'))) {
      if (!listed.has(f.replace(/\.spec\.json$/, ''))) problems.push(`set "${s.id}": ${f} non è elencata nel manifest`);
    }
  }
}
if (problems.length) fail(`manifest non valido:\n${problems.map((p) => `    - ${p}`).join('\n')}`);

// --- generazione in una cartella temporanea
const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'hold-sets-demo-'));
let failed = 0;
const jobs = [];
for (const s of sets) {
  console.log(`[${s.id}] ${s.name} – ${s.description}`);
  for (let n = 1; n <= s.holds.length; n++) {
    const hold = s.holds[n - 1];
    const name = hold.file;
    const outDir = path.join(staging, s.id, 'holds', `Hold${n}`);
    fs.mkdirSync(outDir, { recursive: true });
    try {
      const r = generate(path.join(demoDir, s.id, `${name}.spec.json`), { outDir });
      if (!r.report.ok) {
        failed++;
        console.error(`  ✗ Hold${n} ${name}: VERIFICA FALLITA (modello scartato in ${r.rejected})\n${r.report.errors.map((e) => `      - ${e}`).join('\n')}`);
        continue;
      }
      const st = r.report.stats;
      console.log(`  ✓ Hold${n} ${name}: ${st.sizeMM.map((v) => Math.round(v)).join(' x ')} mm, ${st.triangles} triangoli, ${hold.type}, ${hold.anchoring}`);
      writeJson(path.join(outDir, 'hold.json'), { name: hold.name, type: hold.type, anchoring: hold.anchoring, color: hold.color });
      jobs.push({ glb: r.out, outputs: previewOutputs(r, { onlyPreview: true }) });
    } catch (e) {
      failed++;
      console.error(`  ✗ Hold${n} ${name}: ${e.message}`);
    }
  }
  writeJson(path.join(staging, s.id, 'set.json'), { id: s.id, name: s.name, description: s.description, color: s.color, createdAt: s.createdAt });
}
if (failed) {
  console.error(`✗ ${failed} spec non generate: ${outRoot} non è stata modificata. File di lavoro in ${staging}`);
  process.exit(1);
}
try { await renderPreviews(jobs); } catch (e) {
  console.error(`✗ anteprime: ${e.message}`);
  fs.rmSync(staging, { recursive: true, force: true });
  process.exit(1);
}

// --- sostituzione delle sole cartelle dei set del manifest
fs.mkdirSync(outRoot, { recursive: true });
for (const s of sets) {
  const dest = path.join(outRoot, s.id);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(path.join(staging, s.id), dest, { recursive: true });
}
fs.rmSync(staging, { recursive: true, force: true });
console.log(`✓ ${sets.length} set, ${jobs.length} prese scritte in ${outRoot}`);
