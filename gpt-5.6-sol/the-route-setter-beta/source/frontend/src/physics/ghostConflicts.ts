import type RAPIER from '@dimforge/rapier3d-compat';
import { HOLD_PENETRATION_TOLERANCE_METERS } from '../config/physicsConfig';
import type { GhostConflict } from '../routes/routeTypes';
import { CONTACT_NUMERICAL_EPSILON, holdPairViolatesTolerance, measureHoldPairContact } from './physicsWorld';

/** Hull di una presa in posa world, con forma gia normalizzata e raggio intorno al pivot in metri. */
export interface PosedHull {
  readonly holdId: string;
  /** Copia normalizzata (HOLD_SHAPE_SCALE) dell'hull, esterna al mondo Rapier. */
  readonly shape: RAPIER.Shape;
  readonly radius: number;
  readonly translation: RAPIER.Vector;
  readonly rotation: RAPIER.Rotation;
}

/** Hull di un'ombra con il riferimento alla via di appartenenza. */
export interface GhostHull extends PosedHull {
  readonly routeId: string;
  readonly routeName: string;
}

/**
 * Elenca le compenetrazioni fra le prese della via e le ombre con query forma-forma fuori dal mondo:
 * le ombre non entrano mai fra i collider di validatePose. Usa la misura condivisa con validatePose,
 * quindi stessa tolleranza fra prese (1 mm), stessa normalizzazione e stessa gestione del caso
 * degenere complanare; una misura contraddittoria e segnalata in modo conservativo come conflitto.
 * L'ordine del risultato e deterministico (presa, via, presa ombra).
 */
export function findGhostConflicts(holds: readonly PosedHull[], ghosts: readonly GhostHull[]): GhostConflict[] {
  const conflicts: GhostConflict[] = [];
  const prediction = HOLD_PENETRATION_TOLERANCE_METERS;
  for (const hold of holds) {
    for (const ghost of ghosts) {
      // Broad phase per sfere intorno ai pivot: oltre la somma dei raggi le forme non possono toccarsi.
      const centerDistance = Math.hypot(
        hold.translation.x - ghost.translation.x,
        hold.translation.y - ghost.translation.y,
        hold.translation.z - ghost.translation.z,
      );
      if (!(centerDistance <= hold.radius + ghost.radius + prediction + CONTACT_NUMERICAL_EPSILON)) continue;
      const contact = measureHoldPairContact(
        ghost.shape, ghost.translation, ghost.rotation, hold.shape, hold.translation, hold.rotation, prediction,
      );
      if (!holdPairViolatesTolerance(contact)) continue;
      conflicts.push({ holdId: hold.holdId, ghostRouteId: ghost.routeId, ghostRouteName: ghost.routeName, ghostHoldId: ghost.holdId });
    }
  }
  return conflicts.sort((left, right) => compare(left.holdId, right.holdId)
    || compare(left.ghostRouteId, right.ghostRouteId)
    || compare(left.ghostHoldId, right.ghostHoldId));
}

/** Confronta due conflitti per identita, senza dipendere dall'ordine di calcolo. */
export function sameGhostConflicts(left: readonly GhostConflict[], right: readonly GhostConflict[]): boolean {
  return left.length === right.length && left.every((conflict, index) => conflict.holdId === right[index].holdId
    && conflict.ghostRouteId === right[index].ghostRouteId
    && conflict.ghostHoldId === right[index].ghostHoldId
    && conflict.ghostRouteName === right[index].ghostRouteName);
}

/** Ordinamento lessicografico stabile e indipendente dalla locale. */
function compare(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
