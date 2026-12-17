import { ASSET_CACHE_MODE, fetchBytes } from './http';

/** Scarica il modello GLB della parete senza interpretarlo nel livello API, rivalidando la cache del browser. */
export async function fetchWallModel(signal?: AbortSignal): Promise<ArrayBuffer> {
  return fetchBytes('/api/wall', 'Impossibile caricare il modello della parete.', { signal, cache: ASSET_CACHE_MODE });
}
