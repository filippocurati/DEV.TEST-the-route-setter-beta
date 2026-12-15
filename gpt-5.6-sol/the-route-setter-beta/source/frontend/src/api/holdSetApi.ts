import { AppError } from '../errors/AppError';
import {
  fetchHoldManifest, holdSetEndpoints, isValidHoldSetId, isValidManifestRow, type HoldManifest,
} from './holdApi';
import { fetchJson, fetchNoContent, httpStatusOf, jsonRequest } from './http';

/** Set di prese: insieme di prese che condividono descrizione e colore. */
export interface HoldSet {
  readonly id: string;
  readonly description: string;
  /** Colore del set nel formato `#RRGGBB` (spazio sRGB). */
  readonly color: string;
  readonly holdCount: number;
  readonly createdAt: string;
}

/** Dati modificabili di un set, inviati in creazione e aggiornamento. */
export interface HoldSetInput {
  readonly description: string;
  readonly color: string;
}

export const HOLD_SET_DESCRIPTION_MAX_LENGTH = 200;
export const HOLD_SET_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
export const MAX_MODEL_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_PREVIEW_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Valida e normalizza i dati di un set; restituisce i dati puliti oppure un messaggio di errore. */
export function normalizeHoldSetInput(input: HoldSetInput): { value: HoldSetInput } | { error: string } {
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length === 0) return { error: 'Inserisci una descrizione per il set.' };
  if (description.length > HOLD_SET_DESCRIPTION_MAX_LENGTH) {
    return { error: `La descrizione non puo superare ${HOLD_SET_DESCRIPTION_MAX_LENGTH} caratteri.` };
  }
  if (typeof input.color !== 'string' || !HOLD_SET_COLOR_PATTERN.test(input.color)) {
    return { error: 'Scegli un colore valido nel formato #RRGGBB.' };
  }
  return { value: { description, color: input.color.toUpperCase() } };
}

/** Verifica a runtime la forma di un set ricevuto dal backend. */
export function isValidHoldSet(value: unknown): value is HoldSet {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { id, description, color, holdCount, createdAt } = value as Record<string, unknown>;
  return isValidHoldSetId(id)
    && typeof description === 'string' && description.trim().length > 0
    && description.length <= HOLD_SET_DESCRIPTION_MAX_LENGTH
    && typeof color === 'string' && HOLD_SET_COLOR_PATTERN.test(color)
    && typeof holdCount === 'number' && Number.isInteger(holdCount) && holdCount >= 0
    && typeof createdAt === 'string' && !Number.isNaN(Date.parse(createdAt));
}

/** Convalida un set o interrompe con un errore di parsing sicuro. */
function requireHoldSet(value: unknown): HoldSet {
  if (!isValidHoldSet(value)) {
    throw new AppError('Dati del set di prese non validi.', { category: 'Parsing' });
  }
  return value;
}

/** Sostituisce il messaggio di un errore HTTP con uno specifico per lo stato, mantenendo la correlazione. */
function withStatusMessage(error: unknown, messages: Readonly<Record<number, string>>): unknown {
  const status = httpStatusOf(error);
  if (status === undefined || !(error instanceof AppError) || !messages[status]) return error;
  return new AppError(messages[status], {
    category: 'Http', errorId: error.errorId, requestId: error.requestId, context: error.context,
  });
}

/** Esegue un'operazione traducendo gli stati HTTP noti in messaggi pubblici in italiano. */
async function mapStatus<T>(operation: () => Promise<T>, messages: Readonly<Record<number, string>>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw withStatusMessage(error, messages);
  }
}

const SET_NOT_FOUND = 'Il set di prese richiesto non esiste piu.';

/** Indica se un errore corrisponde a una risorsa inesistente (HTTP 404). */
export function isNotFoundError(error: unknown): boolean {
  return httpStatusOf(error) === 404;
}

/** Percorso base di un set, dopo la validazione dell'identificativo. */
function setPath(setId: string): string {
  if (!isValidHoldSetId(setId)) {
    throw new AppError('Identificativo del set di prese non valido.', { category: 'UI' });
  }
  return `/api/hold-sets/${setId}`;
}

/** Percorso di una presa del set, dopo la validazione degli identificativi. */
function holdPath(setId: string, holdId: string): string {
  if (!/^Hold\d+$/.test(holdId)) {
    throw new AppError('Identificativo della presa non valido.', { category: 'UI' });
  }
  return `${setPath(setId)}/holds/${holdId}`;
}

/** Elenca i set di prese disponibili. */
export async function fetchHoldSets(signal?: AbortSignal): Promise<readonly HoldSet[]> {
  const data = await fetchJson<unknown>('/api/hold-sets', 'Impossibile caricare i set di prese.', { signal, cache: 'no-store' });
  if (!Array.isArray(data) || !data.every(isValidHoldSet) || new Set(data.map(set => set.id)).size !== data.length) {
    throw new AppError('Elenco dei set di prese non valido.', { category: 'Parsing' });
  }
  return data;
}

/** Legge un singolo set; un set inesistente produce un errore HTTP 404 riconoscibile con isNotFoundError. */
export async function fetchHoldSet(setId: string, signal?: AbortSignal): Promise<HoldSet> {
  return requireHoldSet(await mapStatus(
    () => fetchJson<unknown>(setPath(setId), 'Impossibile caricare il set di prese.', { signal, cache: 'no-store' }),
    { 404: SET_NOT_FOUND },
  ));
}

/** Crea un set dopo la validazione lato client di descrizione e colore. */
export async function createHoldSet(input: HoldSetInput): Promise<HoldSet> {
  const normalized = normalizeHoldSetInput(input);
  if ('error' in normalized) throw new AppError(normalized.error, { category: 'UI' });
  return requireHoldSet(await mapStatus(
    () => fetchJson<unknown>('/api/hold-sets', 'Impossibile creare il set di prese.', jsonRequest('POST', normalized.value)),
    { 400: 'Dati del set non validi: controlla descrizione e colore.' },
  ));
}

/** Aggiorna descrizione e colore di un set esistente. */
export async function updateHoldSet(setId: string, input: HoldSetInput): Promise<HoldSet> {
  const normalized = normalizeHoldSetInput(input);
  if ('error' in normalized) throw new AppError(normalized.error, { category: 'UI' });
  return requireHoldSet(await mapStatus(
    () => fetchJson<unknown>(setPath(setId), 'Impossibile aggiornare il set di prese.', jsonRequest('PUT', normalized.value)),
    { 400: 'Dati del set non validi: controlla descrizione e colore.', 404: SET_NOT_FOUND },
  ));
}

/** Elimina un set e tutte le sue prese. */
export async function deleteHoldSet(setId: string): Promise<void> {
  await mapStatus(
    () => fetchNoContent(setPath(setId), 'Impossibile eliminare il set di prese.', { method: 'DELETE' }),
    { 404: SET_NOT_FOUND },
  );
}

/** Elenca le prese del set con la stessa validazione del catalogo di tracciatura. */
export async function fetchSetHolds(setId: string, signal?: AbortSignal): Promise<readonly HoldManifest[]> {
  return mapStatus(() => fetchHoldManifest(holdSetEndpoints(setId), signal), { 404: SET_NOT_FOUND });
}

/** Costruisce il corpo multipart di upload: campo `model` obbligatorio e `preview` PNG opzionale. */
export function buildHoldUploadForm(model: Blob, modelFileName: string, preview?: Blob | null): FormData {
  const form = new FormData();
  form.append('model', model, modelFileName);
  if (preview) {
    form.append('preview', preview, `${modelFileName.replace(/\.glb$/i, '')}.png`);
  }
  return form;
}

/** Carica una presa (un solo GLB per richiesta) e restituisce il manifest creato dal backend. */
export async function uploadHold(setId: string, model: Blob, modelFileName: string, preview?: Blob | null): Promise<HoldManifest> {
  if (model.size === 0 || model.size > MAX_MODEL_UPLOAD_BYTES) {
    throw new AppError('Il modello GLB deve essere non vuoto e non superare 50 MB.', { category: 'UI' });
  }
  const usablePreview = preview && preview.size > 0 && preview.size <= MAX_PREVIEW_UPLOAD_BYTES ? preview : null;
  const data = await mapStatus(() => fetchJson<unknown>(
    `${setPath(setId)}/holds`,
    'Impossibile caricare il modello della presa.',
    { method: 'POST', body: buildHoldUploadForm(model, modelFileName, usablePreview), headers: { Accept: 'application/json' } },
  ), {
    400: 'Modello rifiutato dal server: verifica che sia un GLB valido.',
    404: SET_NOT_FOUND,
    413: 'Modello troppo grande: il limite e 50 MB.',
    415: 'Formato del file non supportato: carica un modello GLB.',
  });
  if (!isValidManifestRow(data)) {
    throw new AppError('Risposta di caricamento della presa non valida.', { category: 'Parsing' });
  }
  return data;
}

/** Sostituisce l'anteprima PNG di una presa del set. */
export async function replaceHoldPreview(setId: string, holdId: string, preview: Blob): Promise<void> {
  if (preview.size === 0 || preview.size > MAX_PREVIEW_UPLOAD_BYTES) {
    throw new AppError('Anteprima non valida o troppo grande (massimo 5 MB).', { category: 'UI' });
  }
  const form = new FormData();
  form.append('preview', preview, `${holdId}.png`);
  await mapStatus(
    () => fetchNoContent(`${holdPath(setId, holdId)}/preview`, 'Impossibile aggiornare l’anteprima della presa.', { method: 'PUT', body: form }),
    { 400: 'Anteprima rifiutata dal server.', 404: 'La presa non esiste piu.' },
  );
}

/** Elimina una presa dal set. */
export async function deleteHold(setId: string, holdId: string): Promise<void> {
  await mapStatus(
    () => fetchNoContent(holdPath(setId, holdId), 'Impossibile eliminare la presa.', { method: 'DELETE' }),
    { 404: 'La presa non esiste piu.' },
  );
}
