import { api } from '../api/client';
import type { HoldSummary } from '../api/types';
import { loadHoldModel, renderPreview, type LoadedHold } from './viewer';

/**
 * Genera nel browser l'anteprima di una presa (PNG 1280×720, fondo trasparente) e la invia al server, che la
 * controlla e la conserva come <code>preview.png</code>. Se il modello è già caricato lo riusa.
 */
export async function uploadPreview(sessionId: string, hold: HoldSummary, model?: LoadedHold): Promise<number> {
  const loaded = model ?? (await loadHoldModel(api.holdModelUrl(sessionId, hold.id, hold.version)));
  const png = await renderPreview(loaded, hold.finalColorLinear);
  const result = await api.putPreview(sessionId, hold.id, png);
  return result.transparentFraction;
}

/**
 * Genera le anteprime mancanti, una presa alla volta. <code>onProgress</code> riceve quante sono fatte e il totale.
 * Restituisce gli errori, uno per presa non riuscita.
 */
export async function uploadMissingPreviews(
  sessionId: string,
  holds: readonly HoldSummary[],
  onProgress: (done: number, total: number) => void,
): Promise<string[]> {
  const errors: string[] = [];
  let done = 0;
  onProgress(done, holds.length);
  for (const hold of holds) {
    try {
      await uploadPreview(sessionId, hold);
    } catch (error) {
      errors.push(`${hold.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
    done += 1;
    onProgress(done, holds.length);
  }
  return errors;
}
