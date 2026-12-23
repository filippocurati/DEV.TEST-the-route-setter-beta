import { api } from '../api/client';
import type { HoldAppearance, HoldSummary, ZonesInfo } from '../api/types';
import { savedHoldShape } from './smoothingService';
import { loadHoldModel, renderPreview, setBaseShape, type FinalMaterialSpec, type LoadedHold, type ZoneAppearance } from './viewer';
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
 * Unisce alle zone l'aspetto finale del server (<code>GET …/appearance</code>: materiali delle zone con i colori dalla
 * foto e materiali in più sui triangoli scelti). Senza zone le etichette sono tutte grip. Null se l'aspetto del server
 * non ha materiali.
 */
export function mergeAppearance(zones: ZoneAppearance | null, look: HoldAppearance | null): ZoneAppearance | null {
  if (!look || look.materials.length === 0) return zones;
  const finalMaterials: FinalMaterialSpec[] = look.materials.map((material) => ({
    id: material.id,
    name: material.name,
    color: [material.baseColorLinear[0], material.baseColorLinear[1], material.baseColorLinear[2]],
    roughness: material.roughness,
  }));
  const triangleMaterial = look.triangleMaterial ?? new Array<number>(look.triangleCount).fill(look.materials[0].id);
  return {
    labels: zones?.labels ?? new Array<number>(look.triangleCount).fill(0),
    materials: zones?.materials ?? [],
    smoothing: zones?.smoothing ?? 0,
    strength: zones?.strength ?? 'normale',
    triangleMaterial,
    finalMaterials,
  };
}

/** Vero se l'aspetto finale della presa dipende dai riporti di colore dalla foto (serve <code>GET …/appearance</code>). */
export function needsServerAppearance(hold: Pick<HoldSummary, 'photoTransfers'>): boolean {
  return (hold.photoTransfers?.colors ?? 0) > 0;
}

/**
 * Aspetto finale come nell'export: zone in uso (da <code>zones</code>, o lette dal server) più i colori dalla foto.
 * Null per la finitura unica senza riporti di colore.
 */
export async function finalAppearance(sessionId: string, hold: HoldSummary, zones?: ZonesInfo | null): Promise<ZoneAppearance | null> {
  const fromZones = zones !== undefined ? appearanceFromInfo(zones) : hold.zones?.used ? appearanceFromInfo(await api.zones(sessionId, hold.id)) : null;
  if (!needsServerAppearance(hold)) return fromZones;
  return mergeAppearance(fromZones, await api.appearance(sessionId, hold.id));
}

/**
 * Genera nel browser l'anteprima di una presa (PNG 1280×720, fondo trasparente) e la invia al server, che la
 * controlla e la conserva come <code>preview.png</code>. Se il modello è già caricato lo riusa. L'anteprima mostra la
 * presa come l'export: levigatura della presa (<code>shape</code>, metri; se non indicata la calcola), zone e colori
 * dalla foto (<code>zones</code>; se non indicato li legge dal server).
 */
export async function uploadPreview(sessionId: string, hold: HoldSummary, model?: LoadedHold, zones?: ZoneAppearance | null, shape?: Float32Array | null): Promise<number> {
  const loaded = model ?? (await loadHoldModel(api.holdModelUrl(sessionId, hold.id, hold.version)));
  const appearance = zones !== undefined ? zones : await finalAppearance(sessionId, hold);
  // Un modello già mostrato ha la sua forma di partenza; altrimenti la si calcola come l'export.
  if (shape !== undefined) setBaseShape(loaded, shape);
  else if (!model) setBaseShape(loaded, (await savedHoldShape(sessionId, hold))?.positionsM ?? null);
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
