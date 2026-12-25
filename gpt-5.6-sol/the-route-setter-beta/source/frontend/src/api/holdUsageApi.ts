import { AppError } from '../errors/AppError';
import { isValidHoldSetId } from './holdApi';
import { fetchJson } from './http';
import { isEntityId, REVISION_STATUSES, type RevisionStatus } from './routeApi';

/** Presenza di una presa di un set in una revisione non storica di una via. */
export interface HoldUsage {
  readonly setId: string;
  readonly holdId: string;
  readonly routeId: string;
  readonly routeName: string;
  readonly zoneName: string;
  readonly revision: number;
  readonly status: RevisionStatus;
}

/** Legge l'uso delle prese di un set, o di tutti i set se non indicato. */
export async function fetchHoldUsage(setId?: string, signal?: AbortSignal): Promise<readonly HoldUsage[]> {
  const query = setId === undefined ? '' : `?setId=${encodeURIComponent(setId)}`;
  const data = await fetchJson<unknown>(`/api/hold-usage${query}`, 'Impossibile verificare le prese gia usate.', { signal, cache: 'no-store' });
  if (!Array.isArray(data) || !data.every(isValidUsage)) {
    throw new AppError('Elenco delle prese usate non valido.', { category: 'Parsing' });
  }
  return data;
}

/** Verifica a runtime una voce dell'elenco. */
function isValidUsage(value: unknown): value is HoldUsage {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return isValidHoldSetId(row.setId) && typeof row.holdId === 'string' && /^Hold\d+$/.test(row.holdId)
    && isEntityId(row.routeId) && typeof row.routeName === 'string' && typeof row.zoneName === 'string'
    && Number.isSafeInteger(row.revision) && (REVISION_STATUSES as readonly unknown[]).includes(row.status);
}

/** Una presa e usata, quindi non disponibile, quando compare in una revisione completata o montata. */
export function isPlaced(usage: HoldUsage): boolean {
  return usage.status === 'Completata' || usage.status === 'Montata';
}

/** Prese usate di un set, per id; se la stessa via ha piu revisioni vale quella montata. */
export function placedHolds(usages: readonly HoldUsage[], setId: string): Map<string, HoldUsage> {
  const placed = new Map<string, HoldUsage>();
  for (const usage of usages) {
    if (usage.setId !== setId || !isPlaced(usage)) continue;
    if (!placed.has(usage.holdId) || usage.status === 'Montata') placed.set(usage.holdId, usage);
  }
  return placed;
}

/** Disponibilita di un set: prese libere sul totale. */
export function availabilityLabel(total: number, used: number): string {
  if (total === 0) return '0 prese';
  return `${Math.max(0, total - used)} di ${total} ${total === 1 ? 'disponibile' : 'disponibili'}`;
}

/** Descrive dove una presa e usata. */
export function usageLabel(usage: HoldUsage): string {
  return `In uso: ${usage.routeName}`;
}
