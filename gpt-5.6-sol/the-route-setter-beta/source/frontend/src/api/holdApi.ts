import { AppError } from '../errors/AppError';
import { ASSET_CACHE_MODE, fetchBytes, fetchJson } from './http';

/** Stato del collider comunicato dal manifest backend. */
export type ColliderStatus = 'Missing' | 'Pending' | 'Ready' | 'Failed';

/** Etichetta in italiano dello stato collider. */
export function colliderStatusLabel(status: ColliderStatus): string {
  switch (status) {
    case 'Ready': return 'Pronto';
    case 'Failed': return 'Fallito';
    case 'Pending': return 'In elaborazione';
    case 'Missing': return 'In attesa';
  }
}

/** Metadati leggeri di una presa, privi del contenuto GLB. */
export interface HoldManifest {
  readonly id: string;
  /** Nome leggibile (nome del file GLB senza estensione); l'id resta la chiave interna. */
  readonly name?: string | null;
  readonly previewUrl: string | null;
  readonly modelUrl: string;
  readonly colliderUrl: string | null;
  readonly colliderStatus: ColliderStatus;
  /** Motivo leggibile del fallimento del collider; valorizzato dal backend solo per lo stato Failed. */
  readonly colliderFailureReason?: string | null;
  readonly optionalAssetUrls: readonly string[];
  /** Codice della tipologia (vedi `GET /api/hold-options`); null o assente se non specificata. */
  readonly type?: string | null;
  /** Codice del sistema di ancoraggio; null o assente se non specificato. */
  readonly anchoring?: string | null;
  /** Colore d'albedo rilevato al caricamento (`#RRGGBB`); null o assente se non rilevato. */
  readonly color?: string | null;
}

/** Documento Convex Hull generato dal backend e consumato direttamente da Rapier. */
export interface HoldColliderDocument {
  readonly sourceHash: string;
  readonly vertices: readonly number[];
  readonly indices: readonly number[];
}

/** Indirizzi del catalogo di un set di prese: manifest, stati e URL canonico del collider. */
export interface HoldCatalogEndpoints {
  readonly manifestUrl: string;
  readonly statusUrl: string;
  /** Restituisce l'URL canonico atteso del collider di una presa del catalogo. */
  colliderUrl(id: string): string;
}

/**
 * Indirizzi del catalogo legacy `holds` (`/api/holds`), usato solo dalle vie create prima della scelta del set.
 */
export const LEGACY_HOLD_ENDPOINTS: HoldCatalogEndpoints = {
  manifestUrl: '/api/holds',
  statusUrl: '/api/holds/status',
  colliderUrl: (id: string) => `/api/holds/${id}/collider`,
};

/** Formato degli identificativi dei set concordato con il backend. */
export const HOLD_SET_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;

/** Verifica che un identificativo di set rispetti il formato concordato. */
export function isValidHoldSetId(value: unknown): value is string {
  return typeof value === 'string' && HOLD_SET_ID_PATTERN.test(value);
}

/** Costruisce gli indirizzi del catalogo di un set, rifiutando identificativi non validi. */
export function holdSetEndpoints(setId: string): HoldCatalogEndpoints {
  if (!isValidHoldSetId(setId)) {
    throw new AppError('Identificativo del set di prese non valido.', { category: 'UI' });
  }
  const base = `/api/hold-sets/${setId}/holds`;
  return {
    manifestUrl: base,
    statusUrl: `${base}/status`,
    colliderUrl: (id: string) => `${base}/${id}/collider`,
  };
}

/** Catalogo in cui valgono gli id `HoldN` di una via: il suo set oppure, per le vie storiche, quello legacy. */
export function routeHoldEndpoints(holdSetId: string | null): HoldCatalogEndpoints {
  return holdSetId === null ? LEGACY_HOLD_ENDPOINTS : holdSetEndpoints(holdSetId);
}

/** Nome da mostrare per una presa: il nome del file se presente, altrimenti l'id. */
export function holdDisplayName(hold: Pick<HoldManifest, 'id' | 'name'>): string {
  const name = typeof hold.name === 'string' ? hold.name.trim() : '';
  return name.length > 0 ? name : hold.id;
}

/** Richiede e valida il solo manifest leggero del catalogo del set indicato. */
export async function fetchHoldManifest(endpoints: HoldCatalogEndpoints, signal?: AbortSignal): Promise<readonly HoldManifest[]> {
  const data = await fetchJson<unknown>(endpoints.manifestUrl, 'Impossibile caricare il catalogo delle prese.', { signal });
  if (!Array.isArray(data) || data.some(row => !isValidManifestRow(row))
    || new Set(data.map(row => row.id)).size !== data.length) {
    throw new AppError('Catalogo delle prese non valido.', { category: 'Parsing' });
  }
  return data as HoldManifest[];
}

/** Valida una singola voce del manifest (usata anche per la risposta di upload). */
export function isValidManifestRow(row: unknown): row is HoldManifest & Record<string, unknown> {
  if (!hasValidReadiness(row, null)) return false;
  const { modelUrl, previewUrl, optionalAssetUrls, name, type, anchoring, color } = row as Record<string, unknown>;
  return isApiPath(modelUrl) && (previewUrl === null || isApiPath(previewUrl))
    && Array.isArray(optionalAssetUrls) && optionalAssetUrls.every(isApiPath)
    && (name === undefined || name === null || (typeof name === 'string' && name.length <= 255))
    // Un codice sconosciuto resta valido: la UI lo mostra come "Non specificato".
    && isOptionalCode(type) && isOptionalCode(anchoring)
    && (color === undefined || color === null || (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)));
}

/** Codice anagrafico facoltativo: testo breve oppure assente/null. */
function isOptionalCode(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.length <= 64);
}

/** Accetta soltanto percorsi relativi alle API della stessa origine. */
function isApiPath(value: unknown): value is string {
  return typeof value === 'string' && /^\/api\/[^\s\\]+$/.test(value);
}

/**
 * Verifica id, stato, URL del collider e motivo del fallimento comuni a manifest e readiness.
 * La readiness esige l'URL canonico della presa; il manifest (endpoints null) accetta qualunque percorso delle API.
 */
function hasValidReadiness(row: unknown, endpoints: HoldCatalogEndpoints | null): row is HoldReadiness & Record<string, unknown> {
  if (!row || typeof row !== 'object') return false;
  const { id, colliderStatus, colliderUrl, colliderFailureReason } = row as Record<string, unknown>;
  if (typeof id !== 'string' || !/^Hold\d+$/.test(id)) return false;
  const readyUrl = endpoints ? colliderUrl === endpoints.colliderUrl(id) : isApiPath(colliderUrl);
  return ['Missing', 'Pending', 'Ready', 'Failed'].includes(colliderStatus as string)
    && (colliderStatus === 'Ready' ? readyUrl : colliderUrl === null)
    && (colliderFailureReason === undefined || colliderFailureReason === null || typeof colliderFailureReason === 'string');
}

/** Scarica un asset binario verificando lo stato HTTP e rivalidando sempre la copia in cache del browser. */
export async function fetchBinaryAsset(url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  return fetchBytes(url, 'Impossibile caricare la risorsa richiesta.', { signal, cache: ASSET_CACHE_MODE });
}

/** Scarica il collider pre-calcolato senza calcoli geometrici nel browser, rivalidando la copia in cache. */
export async function fetchHoldCollider(
  url: string,
  signal?: AbortSignal,
): Promise<HoldColliderDocument> {
  const document = await fetchJson(url, 'Impossibile caricare la geometria fisica della presa.', { signal, cache: ASSET_CACHE_MODE });
  validateColliderDocument(document);
  return document;
}

/** Valida lo schema minimo necessario a ColliderDesc.convexMesh. */
function validateColliderDocument(document: unknown): asserts document is HoldColliderDocument {
  if (!document || typeof document !== 'object' || Array.isArray(document)
    || !('sourceHash' in document) || typeof document.sourceHash !== 'string'
    || !/^sha256:[a-f\d]{64}$/i.test(document.sourceHash)
    || !('vertices' in document) || !Array.isArray(document.vertices)
    || document.vertices.length < 12 || document.vertices.length % 3 !== 0
    || !document.vertices.every(value => typeof value === 'number' && Number.isFinite(value) && Number.isFinite(Math.fround(value)))
    || !('indices' in document) || !Array.isArray(document.indices)
    || document.indices.length < 12 || document.indices.length % 3 !== 0
    || !document.indices.every(index => typeof index === 'number' && Number.isInteger(index)
      && index >= 0 && index <= 0xffffffff && index < (document.vertices as number[]).length / 3)) {
    throw new AppError('La geometria fisica della presa non e valida.', { category: 'Parsing' });
  }
}

/** Stato transitorio aggiornabile senza riscaricare i metadati del catalogo. */
export interface HoldReadiness {
  readonly id: string;
  readonly colliderStatus: ColliderStatus;
  readonly colliderUrl: string | null;
  readonly colliderFailureReason?: string | null;
}

/** Richiede e valida soltanto gli stati dei job del catalogo del set indicato. */
export async function fetchHoldReadiness(endpoints: HoldCatalogEndpoints, signal?: AbortSignal): Promise<readonly HoldReadiness[]> {
  const data = await fetchJson<unknown>(endpoints.statusUrl, 'Impossibile aggiornare la disponibilita delle prese.', { signal, cache: 'no-store' });
  if (!Array.isArray(data) || data.some(row => !hasValidReadiness(row, endpoints))
    || new Set(data.map(row => row.id)).size !== data.length) {
    throw new AppError('Disponibilita delle prese non valida.', { category: 'Parsing' });
  }
  return data as HoldReadiness[];
}
