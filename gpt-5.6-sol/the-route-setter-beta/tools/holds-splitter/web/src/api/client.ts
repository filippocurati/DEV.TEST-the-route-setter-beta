import type {
  ExportJobResult,
  FileSystemListing,
  GlbModelInfo,
  HoldDetail,
  HoldList,
  HoldPatch,
  HoldSummary,
  JobInfo,
  RegionOperationResponse,
  SessionDetail,
  SessionSummary,
  ZoneProposalResponse,
  ZonesInfo,
} from './types';
import type { PanelCorrectionBody, RegionOperationBody } from '../identify/requests';

/** Errore restituito dall'API, con il codice HTTP e il messaggio in italiano del server. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Servizio non raggiungibile: avvia HoldsSplitter.Api sulla porta 5090.');
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text.length > 0 ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const message = (data as { error?: string } | null)?.error ?? `Errore ${response.status}`;
    throw new ApiError(response.status, message);
  }
  return data as T;
}

const enc = encodeURIComponent;

/** Chiamate all'API del server. */
export const api = {
  listFolder: (path: string | null) => request<FileSystemListing>('GET', path ? `/api/fs?path=${enc(path)}` : '/api/fs'),
  inspect: (path: string) => request<{ info: GlbModelInfo }>('POST', '/api/inspect', { path }),
  listSessions: () => request<SessionSummary[]>('GET', '/api/sessions'),
  createSession: (body: unknown) =>
    request<{ session: SessionDetail; job?: JobInfo | null; warning?: string | null }>('POST', '/api/sessions', body),
  getSession: (id: string) => request<SessionDetail>('GET', `/api/sessions/${enc(id)}`),
  patchSession: (id: string, body: Record<string, unknown>) => request<SessionDetail>('PATCH', `/api/sessions/${enc(id)}`, body),
  deleteSession: (id: string) => request<void>('DELETE', `/api/sessions/${enc(id)}`),
  analyze: (id: string) => request<{ job: JobInfo }>('POST', `/api/sessions/${enc(id)}/analyze`, {}),
  correctPanel: (id: string, body: PanelCorrectionBody) => request<{ job: JobInfo }>('POST', `/api/sessions/${enc(id)}/panel`, body),
  regionOperation: (id: string, body: RegionOperationBody) =>
    request<RegionOperationResponse>('POST', `/api/sessions/${enc(id)}/regions/ops`, body),
  undo: (id: string) => request<RegionOperationResponse>('POST', `/api/sessions/${enc(id)}/regions/undo`),
  extract: (id: string, body: { ids?: number[]; force?: boolean } = {}) => request<{ job: JobInfo }>('POST', `/api/sessions/${enc(id)}/extract`, body),
  holds: (id: string) => request<HoldList>('GET', `/api/sessions/${enc(id)}/holds`),
  hold: (id: string, hid: number) => request<HoldDetail>('GET', `/api/sessions/${enc(id)}/holds/${hid}`),
  patchHold: (id: string, hid: number, body: HoldPatch) => request<HoldSummary | null>('PATCH', `/api/sessions/${enc(id)}/holds/${hid}`, body),
  rebuild: (id: string, hid: number) => request<{ job: JobInfo }>('POST', `/api/sessions/${enc(id)}/holds/${hid}/rebuild`, {}),
  zones: (id: string, hid: number) => request<ZonesInfo>('GET', `/api/sessions/${enc(id)}/holds/${hid}/zones`),
  saveZones: (id: string, hid: number, body: { reconFingerprint: string; labels: number[]; source?: string; glossySmoothingIterations?: number; glossySmoothingStrength?: 'normale' | 'forte' }) =>
    request<ZonesInfo>('PUT', `/api/sessions/${enc(id)}/holds/${hid}/zones`, body),
  deleteZones: (id: string, hid: number) => request<ZonesInfo>('DELETE', `/api/sessions/${enc(id)}/holds/${hid}/zones`),
  proposeZones: (id: string, hid: number) => request<ZoneProposalResponse>('POST', `/api/sessions/${enc(id)}/holds/${hid}/zones/propose`, {}),
  startExport: (id: string, body: { targetDirectory: string; includeToReview?: boolean }) =>
    request<{ job: JobInfo }>('POST', `/api/sessions/${enc(id)}/export`, body),
  /** Indirizzo del modello del visualizzatore (metri, riferimento della presa); <code>version</code> cambia a ogni ricostruzione. */
  holdModelUrl: (id: string, hid: number, version: string) => `/api/sessions/${enc(id)}/holds/${hid}/model?v=${enc(version)}`,
  holdPreviewUrl: (id: string, hid: number, version: string) => `/api/sessions/${enc(id)}/holds/${hid}/preview?v=${enc(version)}`,
  /** Invia l'anteprima PNG 1280×720 con fondo trasparente. */
  async putPreview(id: string, hid: number, png: Blob): Promise<{ saved: boolean; transparentFraction: number }> {
    const response = await fetch(`/api/sessions/${enc(id)}/holds/${hid}/preview`, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: png });
    const data = (await response.json().catch(() => null)) as { error?: string; saved?: boolean; transparentFraction?: number } | null;
    if (!response.ok) {
      throw new ApiError(response.status, data?.error ?? `Errore ${response.status}`);
    }
    return { saved: Boolean(data?.saved), transparentFraction: data?.transparentFraction ?? 0 };
  },
  currentJob: () => request<{ job: JobInfo | null }>('GET', '/api/jobs/current'),
  cancelJob: () => request<{ job: JobInfo | null }>('POST', '/api/jobs/current/cancel'),
  /** Indirizzo di un file di analisi; <code>version</code> evita di riusare una copia vecchia nella cache del browser. */
  analysisUrl: (id: string, file: string, version: number | string) => `/api/sessions/${enc(id)}/analysis/${file}?v=${enc(String(version))}`,
  async analysisJson<T>(id: string, file: string, version: number | string): Promise<T> {
    return request<T>('GET', this.analysisUrl(id, file, version));
  },
  async labels(id: string, version: number | string): Promise<Uint16Array> {
    const response = await fetch(this.analysisUrl(id, 'labels.bin', version));
    if (!response.ok) {
      throw new ApiError(response.status, 'Impossibile leggere le etichette delle regioni.');
    }
    return new Uint16Array(await response.arrayBuffer());
  },
};
