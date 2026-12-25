import { AppError } from '../errors/AppError';
import {
  fetchHoldManifest, holdSetEndpoints, isValidHoldSetId, isValidManifestRow, type HoldManifest,
} from './holdApi';
import { invalidateHoldPreview } from '../holds/previewVersions';
import { fetchJson, fetchNoContent, httpStatusOf, jsonRequest } from './http';

/** Set di prese: insieme di prese affini con nome, descrizione e colore indicativo. */
export interface HoldSet {
  readonly id: string;
  /** Nome del set, usato come titolo ovunque. */
  readonly name: string;
  /** Descrizione facoltativa (testo secondario, puo essere vuota). */
  readonly description: string;
  /** Colore indicativo del set nel formato `#RRGGBB` (sRGB): non modifica il colore delle prese. */
  readonly color: string;
  readonly holdCount: number;
  readonly createdAt: string;
}

/** Dati modificabili di un set, inviati in creazione e aggiornamento. */
export interface HoldSetInput {
  readonly name: string;
  readonly description: string;
  readonly color: string;
}

export const HOLD_SET_NAME_MAX_LENGTH = 80;
export const HOLD_SET_DESCRIPTION_MAX_LENGTH = 500;
export const HOLD_NAME_MAX_LENGTH = 80;
export const HOLD_SET_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
export const MAX_MODEL_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_PREVIEW_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Valida e normalizza i dati di un set; restituisce i dati puliti oppure il campo errato e il messaggio. */
export function normalizeHoldSetInput(
  input: HoldSetInput,
): { value: HoldSetInput } | { error: string; field: 'name' | 'description' | 'color' } {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length === 0) return { error: 'Inserisci un nome per il set.', field: 'name' };
  if (name.length > HOLD_SET_NAME_MAX_LENGTH) {
    return { error: `Il nome non puo superare ${HOLD_SET_NAME_MAX_LENGTH} caratteri.`, field: 'name' };
  }
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length > HOLD_SET_DESCRIPTION_MAX_LENGTH) {
    return { error: `La descrizione non puo superare ${HOLD_SET_DESCRIPTION_MAX_LENGTH} caratteri.`, field: 'description' };
  }
  if (typeof input.color !== 'string' || !HOLD_SET_COLOR_PATTERN.test(input.color)) {
    return { error: 'Scegli un colore valido nel formato #RRGGBB.', field: 'color' };
  }
  return { value: { name, description, color: input.color.toUpperCase() } };
}

/** Verifica a runtime la forma di un set ricevuto dal backend. */
export function isValidHoldSet(value: unknown): value is HoldSet {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { id, name, description, color, holdCount, createdAt } = value as Record<string, unknown>;
  return isValidHoldSetId(id)
    && typeof name === 'string' && name.trim().length > 0 && name.length <= HOLD_SET_NAME_MAX_LENGTH
    && typeof description === 'string' && description.length <= HOLD_SET_DESCRIPTION_MAX_LENGTH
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

/** Il 409 di eliminazione porta il testo del backend con il nome della via che usa il set o la presa. */
const IN_USE_POLICY = { publicStatuses: [409] };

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

/** Crea un set dopo la validazione lato client di nome, descrizione e colore. */
export async function createHoldSet(input: HoldSetInput): Promise<HoldSet> {
  const normalized = normalizeHoldSetInput(input);
  if ('error' in normalized) throw new AppError(normalized.error, { category: 'UI' });
  return requireHoldSet(await mapStatus(
    () => fetchJson<unknown>('/api/hold-sets', 'Impossibile creare il set di prese.', jsonRequest('POST', normalized.value)),
    { 400: 'Dati del set non validi: controlla nome, descrizione e colore.' },
  ));
}

/** Aggiorna nome, descrizione e colore di un set esistente: le prese non vengono toccate. */
export async function updateHoldSet(setId: string, input: HoldSetInput): Promise<HoldSet> {
  const normalized = normalizeHoldSetInput(input);
  if ('error' in normalized) throw new AppError(normalized.error, { category: 'UI' });
  return requireHoldSet(await mapStatus(
    () => fetchJson<unknown>(setPath(setId), 'Impossibile aggiornare il set di prese.', jsonRequest('PUT', normalized.value)),
    { 400: 'Dati del set non validi: controlla nome, descrizione e colore.', 404: SET_NOT_FOUND },
  ));
}

/** Elimina un set e tutte le sue prese. */
export async function deleteHoldSet(setId: string): Promise<void> {
  await mapStatus(
    () => fetchNoContent(setPath(setId), 'Impossibile eliminare il set di prese.', { method: 'DELETE' }, IN_USE_POLICY),
    { 404: SET_NOT_FOUND },
  );
}

/** Elenca le prese del set con la stessa validazione del catalogo di tracciatura. */
export async function fetchSetHolds(setId: string, signal?: AbortSignal): Promise<readonly HoldManifest[]> {
  return mapStatus(() => fetchHoldManifest(holdSetEndpoints(setId), signal), { 404: SET_NOT_FOUND });
}

/** Dati anagrafici di una presa inviati al caricamento. */
export interface HoldUploadMetadata {
  /** Nome della presa; assente = nome del file deciso dal backend. */
  readonly name?: string | null;
  /** Codice della tipologia (obbligatorio). */
  readonly type: string;
  /** Codice dell'ancoraggio (obbligatorio). */
  readonly anchoring: string;
  /** Colore rilevato `#RRGGBB`; assente se il rilevamento non e riuscito. */
  readonly color?: string | null;
}

/** Dati anagrafici modificabili di una presa esistente. */
export interface HoldUpdateInput {
  readonly name: string;
  readonly type: string;
  readonly anchoring: string;
}

/** Valida nome, tipologia e ancoraggio di una presa; restituisce i dati puliti oppure il campo errato. */
export function normalizeHoldUpdateInput(
  input: HoldUpdateInput,
): { value: HoldUpdateInput } | { error: string; field: 'name' | 'type' | 'anchoring' } {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length === 0) return { error: 'Inserisci un nome per la presa.', field: 'name' };
  if (name.length > HOLD_NAME_MAX_LENGTH) {
    return { error: `Il nome non puo superare ${HOLD_NAME_MAX_LENGTH} caratteri.`, field: 'name' };
  }
  if (typeof input.type !== 'string' || input.type.trim().length === 0) {
    return { error: 'Scegli la tipologia della presa.', field: 'type' };
  }
  if (typeof input.anchoring !== 'string' || input.anchoring.trim().length === 0) {
    return { error: 'Scegli il sistema di ancoraggio della presa.', field: 'anchoring' };
  }
  return { value: { name, type: input.type.trim(), anchoring: input.anchoring.trim() } };
}

/**
 * Costruisce il corpo multipart di upload: `model` obbligatorio, `preview` PNG facoltativa e i
 * campi testuali `name`, `type`, `anchoring` e `color` (quest'ultimo solo se rilevato).
 */
export function buildHoldUploadForm(
  model: Blob,
  modelFileName: string,
  metadata: HoldUploadMetadata,
  preview?: Blob | null,
): FormData {
  const form = new FormData();
  form.append('model', model, modelFileName);
  if (preview) {
    form.append('preview', preview, `${modelFileName.replace(/\.glb$/i, '')}.png`);
  }
  const name = metadata.name?.trim();
  if (name) form.append('name', name);
  form.append('type', metadata.type);
  form.append('anchoring', metadata.anchoring);
  if (metadata.color && HOLD_SET_COLOR_PATTERN.test(metadata.color)) form.append('color', metadata.color.toUpperCase());
  return form;
}

/** Carica una presa (un solo GLB per richiesta) con i dati anagrafici e restituisce il manifest creato. */
export async function uploadHold(
  setId: string,
  model: Blob,
  modelFileName: string,
  metadata: HoldUploadMetadata,
  preview?: Blob | null,
): Promise<HoldManifest> {
  if (model.size === 0 || model.size > MAX_MODEL_UPLOAD_BYTES) {
    throw new AppError('Il modello GLB deve essere non vuoto e non superare 50 MB.', { category: 'UI' });
  }
  const normalized = normalizeHoldUpdateInput({
    name: metadata.name?.trim() || modelFileName.replace(/\.glb$/i, ''),
    type: metadata.type,
    anchoring: metadata.anchoring,
  });
  if ('error' in normalized) throw new AppError(normalized.error, { category: 'UI' });
  const usablePreview = preview && preview.size > 0 && preview.size <= MAX_PREVIEW_UPLOAD_BYTES ? preview : null;
  const body = buildHoldUploadForm(model, modelFileName, { ...metadata, ...normalized.value }, usablePreview);
  const data = await mapStatus(() => fetchJson<unknown>(
    `${setPath(setId)}/holds`,
    'Impossibile caricare il modello della presa.',
    { method: 'POST', body, headers: { Accept: 'application/json' } },
  ), {
    400: 'Presa rifiutata dal server: verifica che il GLB sia valido e che tipologia e ancoraggio siano corretti.',
    404: SET_NOT_FOUND,
    413: 'Modello troppo grande: il limite e 50 MB.',
    415: 'Formato del file non supportato: carica un modello GLB.',
  });
  if (!isValidManifestRow(data)) {
    throw new AppError('Risposta di caricamento della presa non valida.', { category: 'Parsing' });
  }
  // Il numero della presa puo essere quello di una presa eliminata: la miniatura va riletta.
  invalidateHoldPreview(setId, data.id);
  return data;
}

/** Aggiorna nome, tipologia e ancoraggio di una presa e restituisce il manifest aggiornato. */
export async function updateHold(setId: string, holdId: string, input: HoldUpdateInput): Promise<HoldManifest> {
  const normalized = normalizeHoldUpdateInput(input);
  if ('error' in normalized) throw new AppError(normalized.error, { category: 'UI' });
  const data = await mapStatus(
    () => fetchJson<unknown>(holdPath(setId, holdId), 'Impossibile aggiornare la presa.', jsonRequest('PUT', normalized.value)),
    { 400: 'Dati della presa non validi: controlla nome, tipologia e ancoraggio.', 404: 'La presa non esiste piu.' },
  );
  if (!isValidManifestRow(data) || data.id !== holdId) {
    throw new AppError('Risposta di aggiornamento della presa non valida.', { category: 'Parsing' });
  }
  return data;
}

/** Elimina una presa dal set. */
export async function deleteHold(setId: string, holdId: string): Promise<void> {
  await mapStatus(
    () => fetchNoContent(holdPath(setId, holdId), 'Impossibile eliminare la presa.', { method: 'DELETE' }, IN_USE_POLICY),
    { 404: 'La presa non esiste piu.' },
  );
  invalidateHoldPreview(setId, holdId);
}

/** Voce di un elenco anagrafico (tipologie, ancoraggi): codice stabile ed etichetta in italiano. */
export interface HoldOption {
  readonly code: string;
  readonly label: string;
}

/** Elenchi fissi dell'anagrafica prese, forniti dal backend. */
export interface HoldOptions {
  readonly holdTypes: readonly HoldOption[];
  readonly anchorings: readonly HoldOption[];
}

/** Etichetta mostrata per codici assenti o sconosciuti. */
export const UNSPECIFIED_LABEL = 'Non specificato';

let holdOptionsCache: Promise<HoldOptions> | null = null;

/** Verifica un elenco di opzioni: voci con codice ed etichetta non vuoti, codici univoci. */
function isValidOptionList(value: unknown): value is HoldOption[] {
  return Array.isArray(value) && value.length > 0
    && value.every((item) => item && typeof item === 'object'
      && typeof item.code === 'string' && item.code.length > 0 && item.code.length <= 64
      && typeof item.label === 'string' && item.label.trim().length > 0 && item.label.length <= 120)
    && new Set(value.map((item: HoldOption) => item.code)).size === value.length;
}

/** Legge tipologie e ancoraggi (una sola richiesta per sessione, con cache in memoria). */
export function fetchHoldOptions(): Promise<HoldOptions> {
  if (!holdOptionsCache) {
    holdOptionsCache = fetchJson<unknown>('/api/hold-options', 'Impossibile caricare tipologie e ancoraggi delle prese.')
      .then((data) => {
        const record = data && typeof data === 'object' ? data as Record<string, unknown> : {};
        if (!isValidOptionList(record.holdTypes) || !isValidOptionList(record.anchorings)) {
          throw new AppError('Elenco di tipologie e ancoraggi non valido.', { category: 'Parsing' });
        }
        return { holdTypes: record.holdTypes, anchorings: record.anchorings };
      })
      .catch((error: unknown) => {
        // Un errore non resta in cache: la richiesta successiva riprova.
        holdOptionsCache = null;
        throw error;
      });
  }
  return holdOptionsCache;
}

/** Svuota la cache delle opzioni (usato dai test). */
export function resetHoldOptionsCache(): void {
  holdOptionsCache = null;
}

/** Etichetta di un codice nell'elenco indicato; "Non specificato" per codici assenti o sconosciuti. */
export function optionLabel(options: readonly HoldOption[] | null | undefined, code: string | null | undefined): string {
  if (!code || !options) return UNSPECIFIED_LABEL;
  return options.find((option) => option.code === code)?.label ?? UNSPECIFIED_LABEL;
}

/** Indica se il codice appartiene all'elenco (codici sconosciuti o assenti non sono selezionabili). */
export function isKnownOption(options: readonly HoldOption[], code: string | null | undefined): code is string {
  return !!code && options.some((option) => option.code === code);
}
