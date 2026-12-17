import { AppError } from '../errors/AppError';
import { ASSET_CACHE_MODE, fetchBytes, fetchJson } from './http';

/** Stato del collider comunicato dal manifest backend. */
export type ColliderStatus = 'Missing' | 'Pending' | 'Ready' | 'Failed';

/** Metadati leggeri di una presa, privi del contenuto GLB. */
export interface HoldManifest {
  readonly id: string;
  readonly previewUrl: string | null;
  readonly modelUrl: string;
  readonly colliderUrl: string | null;
  readonly colliderStatus: ColliderStatus;
  /** Motivo leggibile del fallimento del collider; valorizzato dal backend solo per lo stato Failed. */
  readonly colliderFailureReason?: string | null;
  readonly optionalAssetUrls: readonly string[];
}

/** Documento Convex Hull generato dal backend e consumato direttamente da Rapier. */
export interface HoldColliderDocument {
  readonly sourceHash: string;
  readonly vertices: readonly number[];
  readonly indices: readonly number[];
}

/** Richiede e valida il solo manifest leggero del catalogo. */
export async function fetchHoldManifest(signal?: AbortSignal): Promise<readonly HoldManifest[]> {
  const data = await fetchJson<unknown>('/api/holds', 'Impossibile caricare il catalogo delle prese.', { signal });
  if (!Array.isArray(data) || data.some(row => !hasValidReadiness(row, false)
    || !isApiPath(row.modelUrl) || (row.previewUrl !== null && !isApiPath(row.previewUrl))
    || !Array.isArray(row.optionalAssetUrls) || !row.optionalAssetUrls.every(isApiPath))
    || new Set(data.map(row => row.id)).size !== data.length) {
    throw new AppError('Catalogo delle prese non valido.', { category: 'Parsing' });
  }
  return data as HoldManifest[];
}

/** Accetta soltanto percorsi relativi alle API della stessa origine. */
function isApiPath(value: unknown): value is string {
  return typeof value === 'string' && /^\/api\/[^\s\\]+$/.test(value);
}

/**
 * Verifica id, stato, URL del collider e motivo del fallimento comuni a manifest e readiness.
 * La readiness esige l'URL canonico della presa; il manifest accetta qualunque percorso delle API.
 */
function hasValidReadiness(row: unknown, exactColliderUrl = true): row is HoldReadiness & Record<string, unknown> {
  if (!row || typeof row !== 'object') return false;
  const { id, colliderStatus, colliderUrl, colliderFailureReason } = row as Record<string, unknown>;
  const readyUrl = exactColliderUrl ? colliderUrl === `/api/holds/${id}/collider` : isApiPath(colliderUrl);
  return typeof id === 'string' && /^Hold\d+$/.test(id)
    && ['Missing', 'Pending', 'Ready', 'Failed'].includes(colliderStatus as string)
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

/** Richiede e valida soltanto gli stati dei job del catalogo corrente. */
export async function fetchHoldReadiness(signal?: AbortSignal): Promise<readonly HoldReadiness[]> {
  const data = await fetchJson<unknown>('/api/holds/status', 'Impossibile aggiornare la disponibilita delle prese.', { signal, cache: 'no-store' });
  if (!Array.isArray(data) || data.some(row => !hasValidReadiness(row, true))
    || new Set(data.map(row => row.id)).size !== data.length) {
    throw new AppError('Disponibilita delle prese non valida.', { category: 'Parsing' });
  }
  return data as HoldReadiness[];
}
