/**
 * Versioni delle anteprime delle prese dei set nella sessione corrente.
 *
 * Il backend riusa il numero `Hold<n>` dopo un'eliminazione, quindi una presa nuova puo avere lo
 * stesso URL di anteprima di una presa eliminata. Il browser conserva per tutto il documento le
 * immagini gia decodificate per URL (anche con `Cache-Control: no-cache`), percio un `<img>` con lo
 * stesso indirizzo mostrerebbe la miniatura della presa precedente. Ogni caricamento o eliminazione
 * fatti da questa pagina invalida l'anteprima della presa, e le viste aggiungono un parametro di
 * versione all'URL. Dopo un ricaricamento la mappa e vuota: le richieste partono senza parametro e
 * l'ETag del backend garantisce comunque il contenuto aggiornato.
 */

/** URL di anteprima di una presa di un set: `/api/hold-sets/<setId>/holds/Hold<n>/preview`. */
const SET_PREVIEW_URL = /^\/api\/hold-sets\/[a-z0-9][a-z0-9-]{0,62}\/holds\/Hold\d+\/preview$/;

const versions = new Map<string, string>();
let counter = 0;

/** Percorso dell'anteprima di una presa del set. */
function previewPath(setId: string, holdId: string): string {
  return `/api/hold-sets/${setId}/holds/${holdId}/preview`;
}

/** Segna come cambiata l'anteprima della presa (caricata, sostituita o eliminata). */
export function invalidateHoldPreview(setId: string, holdId: string): void {
  counter += 1;
  versions.set(previewPath(setId, holdId), `${Date.now().toString(36)}-${counter}`);
}

/** URL da usare in un `<img>`: con parametro di versione se l'anteprima e cambiata in questa sessione. */
export function versionedPreviewUrl(url: string): string {
  if (!SET_PREVIEW_URL.test(url)) return url;
  const version = versions.get(url);
  return version ? `${url}?v=${version}` : url;
}

/** Dimentica tutte le versioni (usato dai test). */
export function resetPreviewVersions(): void {
  versions.clear();
}
