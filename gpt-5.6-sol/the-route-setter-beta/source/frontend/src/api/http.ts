import { AppError, toAppError, validErrorId, validRequestId } from '../errors/AppError';

/**
 * Politica opzionale per i messaggi di errore delle API dell'anagrafica.
 * Per default il testo remoto non e mai mostrato; il chiamante puo elencare gli stati il cui `message`
 * e un testo applicativo gia destinato all'utente, oppure fissare un messaggio locale per stato.
 */
export interface HttpErrorPolicy {
  /** Stati HTTP per cui il campo `message` di `ErrorResponse` e mostrabile all'utente. */
  readonly publicStatuses?: readonly number[];
  /** Messaggi locali per stato HTTP, prioritari sul messaggio generico del chiamante. */
  readonly statusMessages?: Readonly<Record<number, string>>;
}

/** Legge lo stato HTTP registrato da un errore di trasporto, se presente. */
export function httpStatusOf(error: unknown): number | undefined {
  if (!(error instanceof AppError) || error.category !== 'Http') return undefined;
  const status = Number(error.context.status);
  return Number.isInteger(status) ? status : undefined;
}

/** Conserva solo la correlazione validata; la forma JSON non rende affidabile il testo remoto. */
async function checkedResponse(
  url: string,
  safeMessage: string,
  init?: RequestInit,
  policy?: HttpErrorPolicy,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    throw toAppError(error, safeMessage, { category: 'Network' });
  }
  if (response.ok) return response;

  let errorId: string | undefined;
  let requestId = validRequestId(response.headers.get('X-Request-Id'));
  let message = policy?.statusMessages?.[response.status] ?? safeMessage;
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object' && !Array.isArray(body)
      && 'message' in body && typeof body.message === 'string'
      && 'requestId' in body && validRequestId(body.requestId)) {
      requestId = validRequestId(body.requestId);
      if ('errorId' in body) errorId = validErrorId(body.errorId);
      // Solo per gli stati dichiarati dal chiamante; AppError scarta comunque testi con URL o percorsi.
      if (policy?.publicStatuses?.includes(response.status) && isPublicText(body.message)) message = body.message;
    }
  } catch {
    // HTML, risposte vuote e JSON malformato non diventano messaggi pubblici.
  }
  throw new AppError(message, {
    category: 'Http', errorId, requestId, context: { status: String(response.status) },
  });
}

/** Ammette solo testi brevi, senza markup, percorsi o riferimenti a risorse. */
function isPublicText(value: string): boolean {
  return value.trim().length > 0 && value.length <= 300 && !/[<>/\\@]|https?:/i.test(value);
}

/**
 * Modalita di cache per gli asset di parete e prese (GLB, collider, anteprime): il browser rivalida sempre
 * con il server anche una copia che considera ancora fresca, con una richiesta condizionale (304 se invariata).
 * Evita che un modello sostituito sul server resti in uso dalla cache mentre il collider e gia quello nuovo.
 */
export const ASSET_CACHE_MODE: RequestCache = 'no-cache';

/** Il chiamante valida lo schema del documento; questo livello gestisce trasporto e parsing JSON. */
export async function fetchJson<T = unknown>(
  url: string,
  safeMessage: string,
  init?: RequestInit,
  policy?: HttpErrorPolicy,
): Promise<T> {
  const response = await checkedResponse(url, safeMessage, init, policy);
  try {
    return await response.json() as T;
  } catch (error) {
    throw toAppError(error, safeMessage, {
      category: 'Parsing', requestId: validRequestId(response.headers.get('X-Request-Id')),
    });
  }
}

/** Esegue una richiesta senza corpo di risposta atteso (ad esempio DELETE con 204) verificando solo lo stato HTTP. */
export async function fetchNoContent(
  url: string,
  safeMessage: string,
  init?: RequestInit,
  policy?: HttpErrorPolicy,
): Promise<void> {
  const response = await checkedResponse(url, safeMessage, init, policy);
  try {
    // Consuma un eventuale corpo per liberare la connessione; il contenuto non viene usato.
    await response.arrayBuffer();
  } catch {
    // Il corpo di una risposta riuscita senza contenuto non e significativo.
  }
}

/** Legge il corpo binario e traduce i guasti di trasporto in errori pubblici correlati. */
export async function fetchBytes(url: string, safeMessage: string, init?: RequestInit): Promise<ArrayBuffer> {
  const response = await checkedResponse(url, safeMessage, init);
  try {
    return await response.arrayBuffer();
  } catch (error) {
    throw toAppError(error, safeMessage, {
      category: 'Network', requestId: validRequestId(response.headers.get('X-Request-Id')),
    });
  }
}

/** Costruisce le opzioni di una richiesta con corpo JSON e metodo esplicito. */
export function jsonRequest(method: 'POST' | 'PUT' | 'PATCH', body: unknown, init: RequestInit = {}): RequestInit {
  return {
    ...init,
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  };
}

/** Mantiene il MIME originale delle anteprime, comprese immagini SVG. */
export async function fetchBlob(url: string, safeMessage: string, init?: RequestInit): Promise<Blob> {
  const response = await checkedResponse(url, safeMessage, init);
  try {
    return await response.blob();
  } catch (error) {
    throw toAppError(error, safeMessage, { category: 'Network', requestId: validRequestId(response.headers.get('X-Request-Id')) });
  }
}
