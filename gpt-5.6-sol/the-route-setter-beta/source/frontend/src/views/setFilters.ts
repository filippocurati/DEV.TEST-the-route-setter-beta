import type { HoldSet } from '../api/holdSetApi';
import {
  COLOR_FILTER_DEFAULT_TOLERANCE, COLOR_FILTER_MAX_TOLERANCE, COLOR_FILTER_MIN_TOLERANCE, holdColorDistance,
} from '../holds/colorSimilarity';

/** Criteri di filtro dell'anagrafica dei set. */
export interface SetFilterCriteria {
  /** Testo cercato in nome e descrizione (senza distinzione di maiuscole e accenti). */
  readonly text: string;
  /** Colore di riferimento `#RRGGBB`; null = filtro colore inattivo. */
  readonly color: string | null;
  /** Distanza massima ΔE00 (kL = 2) tra il colore del set e quello di riferimento. */
  readonly tolerance: number;
}

/** Criteri iniziali: nessun filtro attivo. */
export const EMPTY_SET_FILTER: SetFilterCriteria = { text: '', color: null, tolerance: COLOR_FILTER_DEFAULT_TOLERANCE };

/** Normalizza un testo per la ricerca: minuscole, senza accenti e con spazi compattati. */
export function normalizeSearchText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Indica se almeno un filtro e attivo. */
export function hasActiveFilters(criteria: SetFilterCriteria): boolean {
  return normalizeSearchText(criteria.text).length > 0 || criteria.color !== null;
}

/**
 * Filtra i set: ogni parola cercata deve comparire nel nome o nella descrizione; con il filtro
 * colore attivo restano i set il cui colore dista al massimo `tolerance`, ordinati dal piu simile
 * (a parita di distanza resta l'ordine originale).
 */
export function filterHoldSets(sets: readonly HoldSet[], criteria: SetFilterCriteria): HoldSet[] {
  const tokens = normalizeSearchText(criteria.text).split(' ').filter((token) => token.length > 0);
  const tolerance = clampTolerance(criteria.tolerance);
  const matches = sets
    .map((set, index) => ({ set, index, distance: criteria.color ? holdColorDistance(set.color, criteria.color) : 0 }))
    .filter(({ set, distance }) => {
      if (criteria.color && !(distance <= tolerance)) return false;
      if (tokens.length === 0) return true;
      const haystack = normalizeSearchText(`${set.name} ${set.description}`);
      return tokens.every((token) => haystack.includes(token));
    });
  if (criteria.color) matches.sort((a, b) => a.distance - b.distance || a.index - b.index);
  return matches.map(({ set }) => set);
}

/** Riporta la tolleranza nei limiti ammessi dal cursore. */
export function clampTolerance(value: number): number {
  if (!Number.isFinite(value)) return COLOR_FILTER_DEFAULT_TOLERANCE;
  return Math.min(COLOR_FILTER_MAX_TOLERANCE, Math.max(COLOR_FILTER_MIN_TOLERANCE, value));
}

/** Descrizione a parole della tolleranza, per il cursore "Somiglianza". */
export function toleranceLabel(value: number): string {
  if (value <= 10) return 'Molto simile';
  if (value <= 25) return 'Simile';
  if (value <= 38) return 'Affine';
  return 'Ampia';
}

/** Testo del conteggio dei risultati. */
export function resultCountLabel(shown: number, total: number): string {
  return shown === total ? `${total} set` : `${shown} di ${total} set`;
}

const STORAGE_KEY = 'route-setter:set-filters';

/** Legge i filtri salvati nella sessione, scartando contenuti non conformi. */
export function loadStoredFilters(): SetFilterCriteria {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_SET_FILTER;
    const value = JSON.parse(raw) as Partial<SetFilterCriteria>;
    return {
      text: typeof value.text === 'string' ? value.text.slice(0, 200) : '',
      color: typeof value.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.color) ? value.color.toUpperCase() : null,
      tolerance: clampTolerance(Number(value.tolerance)),
    };
  } catch {
    return EMPTY_SET_FILTER;
  }
}

/** Salva i filtri nella sessione (best effort). */
export function storeFilters(criteria: SetFilterCriteria): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(criteria));
  } catch {
    // Storage non disponibile: i filtri restano solo in memoria.
  }
}
