import { api } from '../api/client';
import type { HoldSummary, ZonesInfo } from '../api/types';
import { loadHoldModel, renderPreview, type LoadedHold, type ZoneAppearance } from './viewer';
import type { ZoneMaterialSpec } from './zones';

/**
 * Zone come le userà l'export, dalla risposta del server: etichette salvate, materiali calcolati dal server e passate
 * di levigatura della zona lucida (l'anteprima mostra la forma levigata come il GLB esportato). Null se
 * le zone non sono usate (prese lucide non attive, nessuna zona, zone non più valide).
 */
export function appearanceFromInfo(info: ZonesInfo | null | undefined): ZoneAppearance | null {
  if (!info || !info.used || !info.labels || info.materials.length === 0) return null;
  const materials: ZoneMaterialSpec[] = info.materials.map((material) => ({
    zone: material.zone,
    name: material.zone === 1 ? 'lucido' : 'grip',
    color: [material.baseColorLinear[0], material.baseColorLinear[1], material.baseColorLinear[2]],
    roughness: material.roughness,
  }));
  return { labels: info.labels, materials, smoothing: info.glossySmoothingIterations ?? 0, strength: info.glossySmoothingStrength === 'forte' ? 'forte' : 'normale' };
}

/**
 * Genera nel browser l'anteprima di una presa (PNG 1280×720, fondo trasparente) e la invia al server, che la
 * controlla e la conserva come <code>preview.png</code>. Se il modello è già caricato lo riusa. Con le zone in uso
 * l'anteprima mostra grip e lucido come l'export; se <code>zones</code> non è indicato le legge dal server.
 */
export async function uploadPreview(sessionId: string, hold: HoldSummary, model?: LoadedHold, zones?: ZoneAppearance | null): Promise<number> {
  const loaded = model ?? (await loadHoldModel(api.holdModelUrl(sessionId, hold.id, hold.version)));
  const appearance = zones !== undefined ? zones : hold.zones?.used ? appearanceFromInfo(await api.zones(sessionId, hold.id)) : null;
  const png = await renderPreview(loaded, hold.finalColorLinear, appearance);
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
