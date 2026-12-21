// Prepara la cartella dei Set prese usata dal backend durante i test E2E.
// Viene eseguito nel comando del webServer PRIMA di `dotnet run`: il backend deve trovare il set
// gia completo alla discovery iniziale, altrimenti il worker non accoda i collider delle prese.
// Ogni presa riceve un hold.json (anagrafica) con nome uguale al nome del file GLB senza estensione,
// tipologia e ancoraggio validi (codici di GET /api/hold-options) e colore rilevato null.
//
// Uso: node prepare-hold-sets.mjs <cartella> <setId> <colore> <descrizione> <Hold1> [<Hold2> ...]
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [target, setId, color, description, ...holdIds] = process.argv.slice(2);
const SET_NAME = 'Set E2E di base';
const HOLD_DETAILS = { type: 'maniglione', anchoring: 'bullone', color: null };
if (!target || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(setId ?? '') || !/^#[0-9A-F]{6}$/.test(color ?? '')
  || !description || holdIds.length === 0 || !holdIds.every(id => /^Hold\d+$/.test(id))) {
  console.error('Uso: node prepare-hold-sets.mjs <cartella> <setId> <#RRGGBB> <descrizione> <Hold1> [...]');
  process.exit(2);
}

const directory = resolve(target);
// Protezione: la cartella viene cancellata, quindi deve essere una cartella dedicata ai test.
if (!/[\\/]\.e2e-data[\\/]/.test(directory)) {
  console.error(`Cartella fixture rifiutata (deve stare sotto .e2e-data): ${directory}`);
  process.exit(2);
}

// Prese reali dell'applicazione: <radice app>/holds/Hold<n>/ (modello, anteprima, collider).
const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../holds');

rmSync(directory, { recursive: true, force: true });
const setDirectory = join(directory, setId);
mkdirSync(join(setDirectory, 'holds'), { recursive: true });
writeFileSync(join(setDirectory, 'set.json'), `${JSON.stringify({
  id: setId, name: SET_NAME, description, color, createdAt: '2026-01-01T00:00:00Z',
}, null, 2)}\n`);

for (const id of holdIds) {
  const source = join(sourceRoot, id);
  const files = existsSync(source) ? readdirSync(source).filter(name => statSync(join(source, name)).isFile()) : [];
  if (!files.some(name => name.toLowerCase().endsWith('.glb'))) {
    console.error(`Presa ${id} non trovata o senza modello GLB in ${source}`);
    process.exit(1);
  }
  const destination = join(setDirectory, 'holds', id);
  mkdirSync(destination, { recursive: true });
  for (const name of files) {
    if (/\.glb$/i.test(name) || /^PREV_.+\.png$/i.test(name) || name === 'collider.json') {
      copyFileSync(join(source, name), join(destination, name));
    }
  }
  const model = files.filter(name => name.toLowerCase().endsWith('.glb')).sort()[0];
  writeFileSync(join(destination, 'hold.json'), `${JSON.stringify({
    name: model.replace(/\.glb$/i, ''), ...HOLD_DETAILS,
  }, null, 2)}\n`);
}
console.log(`Fixture E2E pronta: set ${setId} con ${holdIds.join(', ')} in ${directory}`);
