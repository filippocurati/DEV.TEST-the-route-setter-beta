import type { FullConfig } from '@playwright/test';
import { BASE_SET_COLOR, BASE_SET_DESCRIPTION, BASE_SET_HOLDS, BASE_SET_ID, BASE_SET_NAME, holdsApi, holdsStatusApi } from './holdSets';

const READY_TIMEOUT_MS = 120_000;

/**
 * Verifica, prima dei test, che il backend in esecuzione serva il set di base della fixture con le
 * prese attese e i collider pronti. La fixture e creata dal comando del webServer (che parte prima
 * del globalSetup); con E2E_REUSE_SERVER il controllo segnala subito un backend non preparato,
 * invece di far fallire i singoli test in modo confuso. Non modifica mai i dati del backend.
 */
export default async function globalSetup(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error('baseURL non configurato per i test E2E.');
  const hint = 'Avvia il backend con AssetStorage__HoldSetsDirectory sulla cartella preparata da '
    + 'tests/e2e/support/prepare-hold-sets.mjs (lo fa playwright.config.ts se E2E_REUSE_SERVER non e attivo).';

  const set = await getJson(new URL(`/api/hold-sets/${BASE_SET_ID}`, baseURL), hint) as Record<string, unknown>;
  if (set.name !== BASE_SET_NAME || set.description !== BASE_SET_DESCRIPTION || set.color !== BASE_SET_COLOR) {
    throw new Error(`Il set ${BASE_SET_ID} non corrisponde alla fixture attesa. ${hint}`);
  }
  const holds = await getJson(new URL(holdsApi(), baseURL), hint) as Array<Record<string, unknown>>;
  const actual = holds.map(hold => `${String(hold.id)}:${String(hold.name)}`);
  const expected = Object.entries(BASE_SET_HOLDS).map(([id, name]) => `${id}:${name}`);
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Prese del set ${BASE_SET_ID} inattese: ${actual.join(', ')} (attese ${expected.join(', ')}).`);
  }

  // Il worker riusa i collider copiati se il GLB coincide, altrimenti li rigenera: si attende lo stato finale.
  const deadline = Date.now() + READY_TIMEOUT_MS;
  for (;;) {
    const states = await getJson(new URL(holdsStatusApi(), baseURL), hint) as Array<Record<string, unknown>>;
    const notReady = states.filter(state => state.colliderStatus !== 'Ready');
    if (notReady.length === 0) return;
    if (notReady.some(state => state.colliderStatus === 'Failed') || Date.now() > deadline) {
      throw new Error(`Collider del set ${BASE_SET_ID} non pronti: ${JSON.stringify(notReady)}`);
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
}

/** Legge un JSON dal backend (tramite il proxy del frontend) con un errore leggibile. */
async function getJson(url: URL, hint: string): Promise<unknown> {
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`GET ${url.pathname} ha risposto ${response.status}. ${hint}`);
  return response.json();
}
