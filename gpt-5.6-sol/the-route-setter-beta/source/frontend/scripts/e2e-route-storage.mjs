// Archivio vie isolato per i test E2E: mai la cartella routes-data reale.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const PREFIX = 'route-setter-e2e-';
const VARIABLE = 'E2E_ROUTE_STORAGE_ROOT';

/**
 * Crea una cartella temporanea vuota per l'esecuzione corrente e la pubblica nell'ambiente,
 * cosi i worker di Playwright (che rileggono la configurazione) ottengono lo stesso percorso.
 */
export function prepareRouteStorage(environment) {
  const existing = environment[VARIABLE];
  if (existing && isOwnedTemporaryRoot(existing)) return existing;
  const root = mkdtempSync(join(tmpdir(), PREFIX));
  environment[VARIABLE] = root;
  return root;
}

/** Elimina la cartella temporanea dell'esecuzione, solo se creata da prepareRouteStorage. */
export function removeRouteStorage(environment) {
  const root = environment[VARIABLE];
  if (!root || !isOwnedTemporaryRoot(root)) return;
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

/** Accetta solo cartelle dirette della temp di sistema con il prefisso dei test. */
function isOwnedTemporaryRoot(path) {
  const absolute = resolve(path);
  return dirname(absolute) === resolve(tmpdir()) && basename(absolute).startsWith(PREFIX);
}
