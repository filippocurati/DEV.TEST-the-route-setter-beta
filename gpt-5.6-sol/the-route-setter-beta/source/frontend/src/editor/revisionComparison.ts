import type { RevisionStatus } from '../api/routeApi';
import type { HoldPlacement, RevisionOverlay } from '../routes/routeTypes';

/**
 * Colori delle revisioni a confronto, assegnati dalla revisione piu recente alla piu vecchia.
 * Esclusi il grigio delle prese attenuate, il rosso (prese non presenti nella revisione a confronto e
 * compenetrazioni) e l'arancio della selezione.
 */
export const REVISION_COLORS: readonly number[] = Object.freeze([
  0x3b82f6, // blu
  0x22c55e, // verde
  0xa855f7, // viola
  0xeab308, // giallo
  0x06b6d4, // ciano
  0xec4899, // rosa
  0x84cc16, // lime
  0x6366f1, // indaco
]);

/** Distanza massima fra i centri perche una presa sia considerata nella stessa posizione (1 mm). */
export const SAME_POSITION_TOLERANCE_METERS = 0.001;
/** Rotazione massima perche una presa sia considerata nello stesso orientamento (circa 0,5 gradi). */
export const SAME_ROTATION_TOLERANCE_RADIANS = 0.01;

/** Revisione della via con il suo contenuto, come caricata dal backend. */
export interface ComparedRevision {
  readonly number: number;
  readonly status: RevisionStatus;
  readonly holds: readonly HoldPlacement[];
}

/** Voce della legenda del confronto: revisione, colore, prese in posizione diversa e prese della via non presenti. */
export interface RevisionComparisonEntry {
  readonly revision: number;
  readonly status: RevisionStatus;
  /** Colore come intero RGB (0xRRGGBB). */
  readonly color: number;
  /** Colore CSS (#rrggbb) per la legenda. */
  readonly cssColor: string;
  /** Prese della revisione assenti dalla via in lavorazione o in posa diversa. */
  readonly changedHolds: readonly HoldPlacement[];
  /** Prese della via in lavorazione assenti dalla revisione o in posa diversa: non piu presenti rispetto a essa. */
  readonly missingHolds: readonly HoldPlacement[];
  /** Numero totale di prese della revisione. */
  readonly totalHolds: number;
}

/** Colore della revisione nella posizione indicata della legenda (ciclico oltre la tavolozza). */
export function revisionColor(index: number): number {
  return REVISION_COLORS[((index % REVISION_COLORS.length) + REVISION_COLORS.length) % REVISION_COLORS.length];
}

/** Colore CSS #rrggbb di un intero RGB. */
export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

/**
 * Indica se due pose coincidono: stessa presa, centro entro 1 mm e orientamento entro circa 0,5 gradi.
 * I quaternioni q e -q rappresentano la stessa rotazione.
 */
export function samePose(left: HoldPlacement, right: HoldPlacement): boolean {
  if (left.holdId !== right.holdId) return false;
  const distance = Math.hypot(
    left.position[0] - right.position[0],
    left.position[1] - right.position[1],
    left.position[2] - right.position[2],
  );
  if (!(distance <= SAME_POSITION_TOLERANCE_METERS)) return false;
  const leftNorm = Math.hypot(...left.rotation);
  const rightNorm = Math.hypot(...right.rotation);
  if (!(leftNorm > 0) || !(rightNorm > 0)) return false;
  const dot = Math.abs(left.rotation.reduce((sum, value, index) => sum + value * right.rotation[index], 0)) / (leftNorm * rightNorm);
  const angle = 2 * Math.acos(Math.min(1, dot));
  return angle <= SAME_ROTATION_TOLERANCE_RADIANS;
}

/** Prese della revisione che non hanno una presa identica, nella stessa posa, nella via in lavorazione. */
export function changedHolds(revisionHolds: readonly HoldPlacement[], currentHolds: readonly HoldPlacement[]): HoldPlacement[] {
  const current = new Map(currentHolds.map((hold) => [hold.holdId, hold]));
  return revisionHolds.filter((hold) => {
    const match = current.get(hold.holdId);
    return !match || !samePose(hold, match);
  });
}

/**
 * Prese della via in lavorazione che nella revisione mancano o stanno in un'altra posa: e il confronto
 * visto dall'altro lato rispetto a `changedHolds`.
 */
export function missingHolds(currentHolds: readonly HoldPlacement[], revisionHolds: readonly HoldPlacement[]): HoldPlacement[] {
  return changedHolds(currentHolds, revisionHolds);
}

/**
 * Costruisce la legenda del confronto: revisioni dalla piu recente, ciascuna con un colore diverso
 * e le sole prese in posizione diversa rispetto alla via in lavorazione.
 */
export function buildRevisionComparison(
  revisions: readonly ComparedRevision[],
  currentHolds: readonly HoldPlacement[],
): RevisionComparisonEntry[] {
  return [...revisions]
    .sort((left, right) => right.number - left.number)
    .map((revision, index) => {
      const color = revisionColor(index);
      return {
        revision: revision.number,
        status: revision.status,
        color,
        cssColor: cssColor(color),
        changedHolds: changedHolds(revision.holds, currentHolds),
        missingHolds: missingHolds(currentHolds, revision.holds),
        totalHolds: revision.holds.length,
      };
    });
}

/** Prese da mostrare in scena per la revisione scelta: si confronta una revisione alla volta. */
export function toRevisionOverlay(entry: RevisionComparisonEntry): RevisionOverlay {
  return { revision: entry.revision, color: entry.color, holds: entry.changedHolds };
}

/** Identificativi delle prese della via da mostrare come non piu presenti nella revisione scelta. */
export function missingHoldIds(entry: RevisionComparisonEntry): string[] {
  return entry.missingHolds.map((hold) => hold.holdId);
}
