import type { GhostConflict, GhostRoute } from '../routes/routeTypes';
import type { HoldManifest } from '../api/holdApi';
import type { PlacedHoldsEntry } from '../api/routeApi';

/** Chiave localStorage della preferenza "Mostra altre vie". */
export const GHOST_PREFERENCE_KEY = 'theRouteSetter.showOtherRoutes';

/** Sottoinsieme di Storage usato dalla preferenza, sostituibile nei test. */
export interface PreferenceStorage {
  /** Legge un valore salvato. */
  getItem(key: string): string | null;
  /** Salva un valore. */
  setItem(key: string, value: string): void;
}

/** Legge la preferenza; storage assente o inaccessibile equivale a ombre nascoste. */
export function readGhostPreference(storage: PreferenceStorage | null): boolean {
  try {
    return storage?.getItem(GHOST_PREFERENCE_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Salva la preferenza ignorando storage non disponibile (modalita privata, quota). */
export function writeGhostPreference(storage: PreferenceStorage | null, visible: boolean): void {
  try {
    storage?.setItem(GHOST_PREFERENCE_KEY, visible ? 'true' : 'false');
  } catch {
    // La preferenza e un comfort: non deve interrompere la tracciatura.
  }
}

/** Restituisce localStorage se accessibile, altrimenti null. */
export function browserPreferenceStorage(): PreferenceStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Converte le prese delle altre vie nelle ombre della scena, escludendo la via corrente.
 * `manifests` associa a ogni set (null = catalogo legacy) le sue prese; una via il cui set manca nella mappa
 * usa il catalogo della via corrente.
 */
export function toGhostRoutes(
  entries: readonly PlacedHoldsEntry[],
  currentRouteId: string,
  manifests: ReadonlyMap<string | null, readonly HoldManifest[]> = new Map(),
): GhostRoute[] {
  return entries
    .filter((entry) => entry.routeId !== currentRouteId && entry.holds.length > 0)
    .map((entry) => {
      const manifest = manifests.get(entry.holdSetId);
      return { routeId: entry.routeId, routeName: entry.routeName, holds: entry.holds, ...(manifest ? { manifest } : {}) };
    });
}

/** Nome leggibile di una presa; `ghostRouteId` indica la via dell'ombra, assente per la via corrente. */
export type HoldNamer = (holdId: string, ghostRouteId?: string) => string;

/** Righe leggibili che spiegano perche il passaggio a Completata e bloccato. */
export function completionProblems(
  detachedHoldIds: readonly string[],
  conflicts: readonly GhostConflict[],
  nameOf: HoldNamer = (holdId) => holdId,
): string[] {
  return [
    ...detachedHoldIds.map((holdId) => `${nameOf(holdId)}: non agganciata alla parete.`),
    ...conflicts.map((conflict) =>
      `${nameOf(conflict.holdId)}: compenetra ${nameOf(conflict.ghostHoldId, conflict.ghostRouteId)} della via "${conflict.ghostRouteName}".`),
  ];
}

/** Avvertenza del salvataggio di una via in corso che compenetra prese di altre vie. */
export function savedWithConflictsMessage(count: number): string {
  return count === 1
    ? 'La via contiene 1 compenetrazione con altre vie: non potra essere completata finche resta.'
    : `La via contiene ${count} compenetrazioni con altre vie: non potra essere completata finche restano.`;
}

/** Testo del contatore delle compenetrazioni con le altre vie. */
export function conflictCountLabel(count: number): string {
  if (count === 0) return 'Nessuna compenetrazione con altre vie';
  return count === 1 ? '1 compenetrazione con altre vie' : `${count} compenetrazioni con altre vie`;
}
