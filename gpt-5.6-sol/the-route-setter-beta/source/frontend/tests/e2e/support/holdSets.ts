/**
 * Fixture condivisa dei test E2E: set di prese di base, URL dello spazio di lavoro e percorsi API.
 * Il set viene creato da `prepare-hold-sets.mjs` (lanciato dal webServer prima del backend) copiando
 * le prese reali `holds/Hold<n>/`, quindi id e geometrie restano quelli su cui i test sono tarati.
 */

/** Identificativo del set di base, presente solo nella cartella temporanea dei test. */
export const BASE_SET_ID = 'e2e-base';
/** Nome del set di base, mostrato come titolo in anagrafica e tracciatura. */
export const BASE_SET_NAME = 'Set E2E di base';
/** Descrizione del set di base (diversa dal nome, per distinguere i due campi nei test). */
export const BASE_SET_DESCRIPTION = 'Prese reali hold1 e hold2 per i test E2E';
/** Colore del set di base (`#RRGGBB` maiuscolo, come lo salva il backend). */
export const BASE_SET_COLOR = '#E6A25C';

/**
 * Prese copiate nel set di base, con il nome mostrato dall'interfaccia: il nome deriva dal file
 * GLB reale (`holds/Hold1/hold1.glb` -> `hold1`). Il globalSetup verifica che coincidano.
 */
export const BASE_SET_HOLDS = { Hold1: 'hold1', Hold2: 'hold2' } as const;
export type BaseHoldId = keyof typeof BASE_SET_HOLDS;
export const BASE_SET_HOLD_IDS = Object.keys(BASE_SET_HOLDS) as BaseHoldId[];

/** Nome leggibile mostrato in catalogo, messaggi e dettagli per una presa del set di base. */
export function holdName(id: BaseHoldId): string {
  return BASE_SET_HOLDS[id];
}

/** URL relativo dello spazio di tracciatura di un set; `search` (es. `?performance=1`) precede l'hash. */
export function workspaceUrl(setId: string = BASE_SET_ID, search = ''): string {
  return `/${search}#/tracciatura/${setId}`;
}

/** Percorso API del manifest delle prese di un set. */
export function holdsApi(setId: string = BASE_SET_ID): string {
  return `/api/hold-sets/${setId}/holds`;
}

/** Percorso API degli stati collider delle prese di un set. */
export function holdsStatusApi(setId: string = BASE_SET_ID): string {
  return `${holdsApi(setId)}/status`;
}

/** Percorso API di una presa del set (`/model`, `/preview`, `/collider` si aggiungono in coda). */
export function holdApi(id: string, setId: string = BASE_SET_ID): string {
  return `${holdsApi(setId)}/${id}`;
}

/**
 * Cartella temporanea dei Set prese passata al backend (`AssetStorage__HoldSetsDirectory`).
 * Vive in `source/.e2e-data/` (ignorata da git): non sotto `test-results/`, che Playwright svuota a
 * ogni esecuzione anche quando un server gia avviato viene riutilizzato, e fuori dalla radice del
 * frontend, perche su Windows il watcher di Vite tiene aperte le cartelle osservate e il backend non
 * riuscirebbe a rinominarle (eliminazione di set e prese).
 */
export function holdSetsFixtureDirectory(name: 'e2e' | 'performance'): string {
  const url = new URL(`../../../../.e2e-data/${name}/hold-sets`, import.meta.url);
  // file:///C:/... -> C:/... su Windows; i percorsi POSIX restano invariati.
  return decodeURIComponent(url.pathname).replace(/^\/([A-Za-z]:)/, '$1');
}

/** Comando che ricrea da zero la fixture del set di base nella cartella indicata. */
export function prepareHoldSetsCommand(directory: string): string {
  return ['node', 'tests/e2e/support/prepare-hold-sets.mjs', directory, BASE_SET_ID, BASE_SET_COLOR, BASE_SET_NAME, BASE_SET_DESCRIPTION,
    ...BASE_SET_HOLD_IDS].map(argument => `"${argument}"`).join(' ');
}
