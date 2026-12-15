import { fetchBinaryAsset, holdDisplayName, type HoldManifest } from '../api/holdApi';
import { fetchSetHolds, replaceHoldPreview } from '../api/holdSetApi';
import { HoldThumbnailRenderer } from './holdThumbnail';

/** Esito della rigenerazione delle anteprime di un set. */
export interface RegenerationResult {
  readonly total: number;
  readonly updated: number;
  /** Nomi delle prese la cui anteprima non e stata aggiornata. */
  readonly failed: readonly string[];
}

/** Avanzamento: prese completate, totale e presa in lavorazione. */
export type RegenerationProgress = (done: number, total: number, current: string | null) => void;

/**
 * Rigenera in sequenza le anteprime di tutte le prese di un set con il nuovo colore:
 * scarica il modello, lo renderizza con un unico renderer e sostituisce il PNG sul backend.
 * Gli errori della singola presa non interrompono il lotto.
 */
export async function regenerateSetPreviews(
  setId: string,
  color: string,
  onProgress: RegenerationProgress,
  holds?: readonly HoldManifest[],
): Promise<RegenerationResult> {
  const list = holds ?? await fetchSetHolds(setId);
  const renderer = new HoldThumbnailRenderer();
  const failed: string[] = [];
  let updated = 0;
  try {
    for (const [index, hold] of list.entries()) {
      onProgress(index, list.length, holdDisplayName(hold));
      try {
        const bytes = await fetchBinaryAsset(hold.modelUrl);
        const png = await renderer.render(bytes, color);
        await replaceHoldPreview(setId, hold.id, png);
        updated += 1;
      } catch {
        failed.push(holdDisplayName(hold));
      }
    }
  } finally {
    renderer.dispose();
  }
  onProgress(list.length, list.length, null);
  return { total: list.length, updated, failed };
}

/** Testo riassuntivo dell'esito della rigenerazione. */
export function regenerationSummary(result: RegenerationResult): string {
  if (result.total === 0) return 'Nessuna anteprima da aggiornare.';
  const base = `Anteprime aggiornate: ${result.updated} di ${result.total}.`;
  return result.failed.length === 0 ? base : `${base} Non aggiornate: ${result.failed.join(', ')}.`;
}
