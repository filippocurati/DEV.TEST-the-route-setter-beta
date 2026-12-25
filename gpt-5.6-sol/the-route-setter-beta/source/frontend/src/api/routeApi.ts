import { AppError } from '../errors/AppError';
import type { CameraPlacement, HoldPlacement, RouteSceneState } from '../routes/routeTypes';
import { isValidHoldSetId } from './holdApi';
import { fetchJson, fetchNoContent, type HttpErrorPolicy } from './http';

/** Stato di una revisione come serializzato dal backend. */
export type RevisionStatus = 'InCorso' | 'Completata' | 'Montata' | 'Smontata';

/** Stati ammessi, nell'ordine del ciclo di vita. */
export const REVISION_STATUSES: readonly RevisionStatus[] = Object.freeze(['InCorso', 'Completata', 'Montata', 'Smontata']);

/** Zona della palestra: raggruppamento di vie con nome, descrizione e foto. */
export interface Zone {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly photoUrl: string | null;
  readonly routeCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Revisione aperta diversa da quella che determina lo stato della via. */
export interface OpenRevisionInfo {
  readonly number: number;
  readonly status: RevisionStatus;
}

/** Sommario di una via per gli elenchi. */
export interface RouteSummary {
  readonly id: string;
  readonly zoneId: string;
  readonly name: string;
  readonly description: string;
  /** Numero della catena; stringa vuota se non indicato. */
  readonly chainNumber: string;
  /** Set di prese della via; null per le vie storiche sul catalogo legacy. */
  readonly holdSetId: string | null;
  readonly status: RevisionStatus;
  readonly openRevision: OpenRevisionInfo | null;
  readonly currentRevision: number;
  readonly previewUrl: string | null;
  readonly holdCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Voce dello storico degli stati di una revisione. */
export interface StatusChange {
  readonly status: RevisionStatus;
  readonly at: string;
}

/** Riepilogo di una revisione nel dettaglio via. */
export interface RevisionSummary {
  readonly number: number;
  readonly status: RevisionStatus;
  readonly version: number;
  readonly holdCount: number;
  readonly previewUrl: string | null;
  readonly supersededBy: number | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly statusHistory: readonly StatusChange[];
}

/** Dettaglio di una via con tutte le revisioni in ordine di numero. */
export interface RouteDetail extends RouteSummary {
  readonly revisions: readonly RevisionSummary[];
}

/** Revisione completa con camera e prese. */
export interface Revision {
  readonly routeId: string;
  readonly number: number;
  readonly status: RevisionStatus;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly statusHistory: readonly StatusChange[];
  readonly supersededBy: number | null;
  readonly camera: CameraPlacement | null;
  readonly holds: readonly HoldPlacement[];
}

/** Prese di una revisione Completata o Montata di un'altra via della zona. */
export interface PlacedHoldsEntry {
  readonly routeId: string;
  readonly routeName: string;
  readonly revision: number;
  readonly status: RevisionStatus;
  /** Set in cui risolvere gli id delle prese; null per il catalogo legacy. */
  readonly holdSetId: string | null;
  readonly holds: readonly HoldPlacement[];
}

/** Dati modificabili di zona e via. */
export interface NameDescription {
  readonly name: string;
  readonly description: string;
}

/** Dati anagrafici modificabili di una via. */
export interface RouteWrite extends NameDescription {
  /** Numero della catena, facoltativo (stringa vuota se assente). */
  readonly chainNumber: string;
}

/** Dati di una nuova via: il set di prese si sceglie qui e non cambia piu. */
export interface RouteCreate extends RouteWrite {
  readonly holdSetId: string;
}

/** Lunghezza massima del numero della catena accettata dal backend. */
export const MAX_CHAIN_NUMBER_LENGTH = 20;

/** Dimensione massima della foto di zona accettata dal backend. */
export const MAX_ZONE_PHOTO_BYTES = 10 * 1024 * 1024;
/** Tipi immagine accettati per la foto di zona. */
export const ZONE_PHOTO_TYPES: readonly string[] = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);

// I 400/409 dell'anagrafica portano testi italiani gia scritti per l'utente (contratto ErrorResponse).
const PUBLIC_ERRORS: HttpErrorPolicy = { publicStatuses: [400, 409] };
const NOT_FOUND_MESSAGE = 'Elemento non trovato: potrebbe essere stato eliminato.';
const READ_POLICY: HttpErrorPolicy = { publicStatuses: [400, 409], statusMessages: { 404: NOT_FOUND_MESSAGE } };
const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** Elenca le zone in ordine di creazione. */
export async function fetchZones(signal?: AbortSignal): Promise<readonly Zone[]> {
  const data = await fetchJson('/api/zones', 'Impossibile caricare le zone.', { signal, cache: 'no-store' }, READ_POLICY);
  return parseList(data, parseZone, 'Elenco delle zone non valido.');
}

/** Legge una zona. */
export async function fetchZone(zoneId: string, signal?: AbortSignal): Promise<Zone> {
  const data = await fetchJson(`/api/zones/${segment(zoneId)}`, 'Impossibile caricare la zona.', { signal, cache: 'no-store' }, READ_POLICY);
  return expectValid(parseZone(data), 'Zona non valida.');
}

/** Crea una zona. */
export async function createZone(input: NameDescription): Promise<Zone> {
  const data = await fetchJson('/api/zones', 'Impossibile creare la zona.', {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(input),
  }, PUBLIC_ERRORS);
  return expectValid(parseZone(data), 'Zona non valida.');
}

/** Aggiorna nome e descrizione di una zona. */
export async function updateZone(zoneId: string, input: NameDescription): Promise<Zone> {
  const data = await fetchJson(`/api/zones/${segment(zoneId)}`, 'Impossibile aggiornare la zona.', {
    method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(input),
  }, READ_POLICY);
  return expectValid(parseZone(data), 'Zona non valida.');
}

/** Elimina una zona vuota; una zona con vie e rifiutata dal backend con 409. */
export async function deleteZone(zoneId: string): Promise<void> {
  await fetchNoContent(`/api/zones/${segment(zoneId)}`, 'Impossibile eliminare la zona.', { method: 'DELETE' }, READ_POLICY);
}

/** Verifica tipo e dimensione della foto prima dell'invio; restituisce un messaggio o null se valida. */
export function validateZonePhoto(file: { readonly size: number; readonly type: string }): string | null {
  if (!ZONE_PHOTO_TYPES.includes(file.type)) return 'Formato della foto non supportato: usare JPEG, PNG o WebP.';
  if (file.size <= 0) return 'Il file della foto e vuoto.';
  if (file.size > MAX_ZONE_PHOTO_BYTES) return 'La foto supera 10 MB: scegliere un\'immagine piu leggera.';
  return null;
}

/** Sostituisce la foto della zona inviando il file come corpo binario. */
export async function uploadZonePhoto(zoneId: string, photo: Blob): Promise<Zone> {
  const data = await fetchJson(`/api/zones/${segment(zoneId)}/photo`, 'Impossibile salvare la foto della zona.', {
    method: 'PUT', headers: { 'Content-Type': photo.type || 'application/octet-stream' }, body: photo,
  }, {
    publicStatuses: [400],
    statusMessages: { 404: NOT_FOUND_MESSAGE, 413: 'La foto supera 10 MB: scegliere un\'immagine piu leggera.' },
  });
  return expectValid(parseZone(data), 'Zona non valida.');
}

/** Elenca i sommari delle vie di una zona. */
export async function fetchZoneRoutes(zoneId: string, signal?: AbortSignal): Promise<readonly RouteSummary[]> {
  const data = await fetchJson(`/api/zones/${segment(zoneId)}/routes`, 'Impossibile caricare le vie della zona.', {
    signal, cache: 'no-store',
  }, READ_POLICY);
  return parseList(data, parseRouteSummary, 'Elenco delle vie non valido.');
}

/** Crea una via con la revisione 1 in corso, vuota. */
export async function createRoute(zoneId: string, input: RouteCreate): Promise<RouteDetail> {
  const data = await fetchJson(`/api/zones/${segment(zoneId)}/routes`, 'Impossibile creare la via.', {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(input),
  }, READ_POLICY);
  return expectValid(parseRouteDetail(data), 'Via non valida.');
}

/** Prese delle revisioni Completata e Montata della zona, esclusa la via indicata. */
export async function fetchPlacedHolds(zoneId: string, excludeRouteId?: string, signal?: AbortSignal): Promise<readonly PlacedHoldsEntry[]> {
  const query = excludeRouteId ? `?excludeRouteId=${encodeURIComponent(excludeRouteId)}` : '';
  const data = await fetchJson(`/api/zones/${segment(zoneId)}/placed-holds${query}`, 'Impossibile caricare le prese delle altre vie.', {
    signal, cache: 'no-store',
  }, READ_POLICY);
  return parseList(data, parsePlacedHoldsEntry, 'Prese delle altre vie non valide.');
}

/** Legge il dettaglio di una via. */
export async function fetchRoute(routeId: string, signal?: AbortSignal): Promise<RouteDetail> {
  const data = await fetchJson(`/api/routes/${segment(routeId)}`, 'Impossibile caricare la via.', { signal, cache: 'no-store' }, READ_POLICY);
  return expectValid(parseRouteDetail(data), 'Via non valida.');
}

/** Aggiorna nome, descrizione e numero della catena della via. */
export async function updateRoute(routeId: string, input: RouteWrite): Promise<RouteDetail> {
  const data = await fetchJson(`/api/routes/${segment(routeId)}`, 'Impossibile aggiornare la via.', {
    method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(input),
  }, READ_POLICY);
  return expectValid(parseRouteDetail(data), 'Via non valida.');
}

/** Elimina una via mai montata; le altre restano nello storico (409). */
export async function deleteRoute(routeId: string): Promise<void> {
  await fetchNoContent(`/api/routes/${segment(routeId)}`, 'Impossibile eliminare la via.', { method: 'DELETE' }, READ_POLICY);
}

/** Crea una nuova revisione in corso copiando la revisione montata. */
export async function createRevision(routeId: string): Promise<Revision> {
  const data = await fetchJson(`/api/routes/${segment(routeId)}/revisions`, 'Impossibile creare la nuova revisione.', {
    method: 'POST',
  }, READ_POLICY);
  return expectValid(parseRevision(data), 'Revisione non valida.');
}

/** Legge una revisione completa di camera e prese. */
export async function fetchRevision(routeId: string, number: number, signal?: AbortSignal): Promise<Revision> {
  const data = await fetchJson(`/api/routes/${segment(routeId)}/revisions/${revisionNumber(number)}`, 'Impossibile caricare la revisione.', {
    signal, cache: 'no-store',
  }, READ_POLICY);
  return expectValid(parseRevision(data), 'Revisione non valida.');
}

/** Salva camera e prese di una revisione in corso con concorrenza ottimistica. */
export async function saveRevisionContent(
  routeId: string,
  number: number,
  expectedVersion: number,
  state: RouteSceneState,
): Promise<Revision> {
  const data = await fetchJson(`/api/routes/${segment(routeId)}/revisions/${revisionNumber(number)}`, 'Impossibile salvare la via.', {
    method: 'PUT', headers: JSON_HEADERS,
    body: JSON.stringify({ expectedVersion, camera: state.camera, holds: state.holds }),
  }, { ...READ_POLICY, statusMessages: { ...READ_POLICY.statusMessages, 413: 'La via e troppo grande per essere salvata.' } });
  return expectValid(parseRevision(data), 'Revisione non valida.');
}

/** Invia la miniatura JPEG della revisione in corso. */
export async function uploadRevisionPreview(routeId: string, number: number, preview: Blob): Promise<RevisionSummary> {
  const data = await fetchJson(`/api/routes/${segment(routeId)}/revisions/${revisionNumber(number)}/preview`, 'Impossibile salvare la miniatura della via.', {
    method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: preview,
  }, READ_POLICY);
  return expectValid(parseRevisionSummary(data), 'Revisione non valida.');
}

/** Elimina una revisione aperta successiva alla prima. */
export async function deleteRevision(routeId: string, number: number): Promise<void> {
  await fetchNoContent(`/api/routes/${segment(routeId)}/revisions/${revisionNumber(number)}`, 'Impossibile eliminare la revisione.', {
    method: 'DELETE',
  }, READ_POLICY);
}

/** Richiede un passaggio di stato; restituisce il dettaglio della via aggiornato. */
export async function changeRevisionStatus(
  routeId: string,
  number: number,
  target: RevisionStatus,
  expectedVersion: number,
): Promise<RouteDetail> {
  const data = await fetchJson(`/api/routes/${segment(routeId)}/revisions/${revisionNumber(number)}/status`, 'Impossibile cambiare lo stato della via.', {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ target, expectedVersion }),
  }, READ_POLICY);
  return expectValid(parseRouteDetail(data), 'Via non valida.');
}

/** Identificativo generato dal server: 32 cifre esadecimali minuscole. */
export function isEntityId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f\d]{32}$/.test(value);
}

/** Accetta soltanto percorsi relativi alle API della stessa origine, eventualmente con query. */
export function isApiResourcePath(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 512 && /^\/api\/[^\s\\"'<>]+$/.test(value) && !value.includes('//');
}

/** Valida un elemento di zona. */
export function parseZone(value: unknown): Zone | null {
  const row = record(value);
  if (!row || !isEntityId(row.id) || !isText(row.name) || typeof row.description !== 'string'
    || !(row.photoUrl === null || isApiResourcePath(row.photoUrl)) || !isCount(row.routeCount)
    || !isTimestamp(row.createdAt) || !isTimestamp(row.updatedAt)) return null;
  return {
    id: row.id, name: row.name, description: row.description, photoUrl: row.photoUrl as string | null,
    routeCount: row.routeCount as number, createdAt: row.createdAt as string, updatedAt: row.updatedAt as string,
  };
}

/** Valida un sommario di via. */
export function parseRouteSummary(value: unknown): RouteSummary | null {
  const row = record(value);
  if (!row || !isEntityId(row.id) || !isEntityId(row.zoneId) || !isText(row.name) || typeof row.description !== 'string'
    || !(row.chainNumber === undefined || isChainNumber(row.chainNumber)) || !isOptionalHoldSetId(row.holdSetId)
    || !isStatus(row.status) || !isRevisionNumber(row.currentRevision)
    || !(row.previewUrl === null || isApiResourcePath(row.previewUrl)) || !isCount(row.holdCount)
    || !isTimestamp(row.createdAt) || !isTimestamp(row.updatedAt)) return null;
  let openRevision: OpenRevisionInfo | null = null;
  if (row.openRevision !== null) {
    const open = record(row.openRevision);
    if (!open || !isRevisionNumber(open.number) || !isStatus(open.status)) return null;
    openRevision = { number: open.number, status: open.status };
  }
  return {
    id: row.id, zoneId: row.zoneId, name: row.name, description: row.description,
    chainNumber: (row.chainNumber as string | undefined) ?? '', holdSetId: row.holdSetId ?? null, status: row.status, openRevision,
    currentRevision: row.currentRevision, previewUrl: row.previewUrl as string | null, holdCount: row.holdCount as number,
    createdAt: row.createdAt as string, updatedAt: row.updatedAt as string,
  };
}

/** Valida il dettaglio di una via con le revisioni. */
export function parseRouteDetail(value: unknown): RouteDetail | null {
  const summary = parseRouteSummary(value);
  const revisions = record(value)?.revisions;
  if (!summary || !Array.isArray(revisions) || revisions.length === 0) return null;
  const parsed = revisions.map(parseRevisionSummary);
  if (parsed.some((revision) => revision === null)) return null;
  const numbers = parsed.map((revision) => revision!.number);
  if (new Set(numbers).size !== numbers.length) return null;
  return { ...summary, revisions: (parsed as RevisionSummary[]).sort((a, b) => a.number - b.number) };
}

/** Valida il riepilogo di una revisione. */
export function parseRevisionSummary(value: unknown): RevisionSummary | null {
  const row = record(value);
  if (!row || !isRevisionNumber(row.number) || !isStatus(row.status) || !isCount(row.version) || !isCount(row.holdCount)
    || !(row.previewUrl === null || isApiResourcePath(row.previewUrl))
    || !(row.supersededBy === null || isRevisionNumber(row.supersededBy))
    || !isTimestamp(row.createdAt) || !isTimestamp(row.updatedAt)) return null;
  const history = parseHistory(row.statusHistory);
  if (!history) return null;
  return {
    number: row.number, status: row.status, version: row.version as number, holdCount: row.holdCount as number,
    previewUrl: row.previewUrl as string | null, supersededBy: row.supersededBy as number | null,
    createdAt: row.createdAt as string, updatedAt: row.updatedAt as string, statusHistory: history,
  };
}

/** Valida una revisione completa, comprese camera e prese. */
export function parseRevision(value: unknown): Revision | null {
  const row = record(value);
  if (!row || !isEntityId(row.routeId) || !isRevisionNumber(row.number) || !isStatus(row.status) || !isCount(row.version)
    || !isTimestamp(row.createdAt) || !isTimestamp(row.updatedAt)
    || !(row.supersededBy === null || isRevisionNumber(row.supersededBy))) return null;
  const history = parseHistory(row.statusHistory);
  const camera = row.camera === null ? null : parseCamera(row.camera);
  const holds = parseHolds(row.holds);
  if (!history || camera === undefined || !holds) return null;
  return {
    routeId: row.routeId, number: row.number, status: row.status, version: row.version as number,
    createdAt: row.createdAt as string, updatedAt: row.updatedAt as string, statusHistory: history,
    supersededBy: row.supersededBy as number | null, camera, holds,
  };
}

/** Valida le prese di un'altra via della zona. */
export function parsePlacedHoldsEntry(value: unknown): PlacedHoldsEntry | null {
  const row = record(value);
  if (!row || !isEntityId(row.routeId) || !isText(row.routeName) || !isRevisionNumber(row.revision) || !isStatus(row.status)
    || !isOptionalHoldSetId(row.holdSetId)) return null;
  const holds = parseHolds(row.holds);
  if (!holds) return null;
  return { routeId: row.routeId, routeName: row.routeName, revision: row.revision, status: row.status, holdSetId: row.holdSetId ?? null, holds };
}

/** Valida la struttura di una presa salvata; la verifica geometrica resta alla scena. */
export function parseHoldPlacementDto(value: unknown): HoldPlacement | null {
  const row = record(value);
  if (!row || typeof row.holdId !== 'string' || !/^Hold\d+$/.test(row.holdId)
    || (row.physicalState !== 'attached' && row.physicalState !== 'detached')
    || !isTuple(row.position, 3) || !isTuple(row.rotation, 4)
    || !(row.attachmentNormal === null || isTuple(row.attachmentNormal, 3))
    || !(row.contactPoint === null || isTuple(row.contactPoint, 3))
    || !(row.contactFeatureId === null || (Number.isSafeInteger(row.contactFeatureId)))
    || typeof row.twistRadians !== 'number' || !Number.isFinite(row.twistRadians)) return null;
  return {
    holdId: row.holdId,
    physicalState: row.physicalState,
    position: row.position as unknown as [number, number, number],
    rotation: row.rotation as unknown as [number, number, number, number],
    attachmentNormal: row.attachmentNormal as [number, number, number] | null,
    contactPoint: row.contactPoint as [number, number, number] | null,
    contactFeatureId: row.contactFeatureId as number | null,
    twistRadians: row.twistRadians,
  };
}

/** Converte un elenco validando ogni elemento; un elemento non valido invalida l'intera risposta. */
function parseList<T>(data: unknown, parse: (value: unknown) => T | null, message: string): readonly T[] {
  if (!Array.isArray(data)) throw new AppError(message, { category: 'Parsing' });
  const parsed = data.map(parse);
  if (parsed.some((item) => item === null)) throw new AppError(message, { category: 'Parsing' });
  return parsed as T[];
}

/** Interrompe con un errore di parsing pubblico se la validazione ha fallito. */
function expectValid<T>(value: T | null, message: string): T {
  if (value === null) throw new AppError(message, { category: 'Parsing' });
  return value;
}

/** Valida e codifica un identificativo prima di inserirlo in un percorso. */
function segment(id: string): string {
  if (!isEntityId(id)) throw new AppError(NOT_FOUND_MESSAGE, { category: 'UI' });
  return id;
}

/** Valida il numero di revisione prima di inserirlo in un percorso. */
function revisionNumber(number: number): string {
  if (!isRevisionNumber(number)) throw new AppError(NOT_FOUND_MESSAGE, { category: 'UI' });
  return String(number);
}

/** Restituisce l'oggetto JSON semplice, oppure null. */
function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** Testo non vuoto di lunghezza ragionevole. */
function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 2000;
}

/** Numero della catena: testo eventualmente vuoto entro il limite del backend. */
function isChainNumber(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_CHAIN_NUMBER_LENGTH;
}

/** Set di prese della via: assente o null per il catalogo legacy. */
function isOptionalHoldSetId(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || isValidHoldSetId(value);
}

/** Intero non negativo. */
function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** Numero di revisione, da 1. */
function isRevisionNumber(value: unknown): value is number {
  return isCount(value) && value >= 1;
}

/** Stato di revisione noto. */
function isStatus(value: unknown): value is RevisionStatus {
  return typeof value === 'string' && (REVISION_STATUSES as readonly string[]).includes(value);
}

/** Istante ISO-8601 interpretabile. */
function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 64 && !Number.isNaN(Date.parse(value));
}

/** Tupla di numeri finiti della lunghezza richiesta. */
function isTuple(value: unknown, length: number): boolean {
  return Array.isArray(value) && value.length === length && value.every((component) => typeof component === 'number' && Number.isFinite(component));
}

/** Valida lo storico degli stati. */
function parseHistory(value: unknown): readonly StatusChange[] | null {
  if (!Array.isArray(value)) return null;
  const history: StatusChange[] = [];
  for (const item of value) {
    const row = record(item);
    if (!row || !isStatus(row.status) || !isTimestamp(row.at)) return null;
    history.push({ status: row.status, at: row.at });
  }
  return history;
}

/** Valida la camera salvata; undefined se non valida. */
function parseCamera(value: unknown): CameraPlacement | undefined {
  const row = record(value);
  if (!row || !isTuple(row.position, 3) || !isTuple(row.target, 3)) return undefined;
  return {
    position: row.position as unknown as [number, number, number],
    target: row.target as unknown as [number, number, number],
  };
}

/** Valida l'elenco delle prese; holdId duplicati e voci malformate invalidano l'elenco. */
function parseHolds(value: unknown): readonly HoldPlacement[] | null {
  if (!Array.isArray(value) || value.length > 500) return null;
  const holds = value.map(parseHoldPlacementDto);
  if (holds.some((hold) => hold === null)) return null;
  const ids = holds.map((hold) => hold!.holdId);
  if (new Set(ids).size !== ids.length) return null;
  return holds as HoldPlacement[];
}
