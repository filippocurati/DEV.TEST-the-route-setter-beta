import type {
  ExportJobResult,
  FileSystemListing,
  GlbModelInfo,
  HoldAppearance,
  HoldDetail,
  HoldList,
  HoldPatch,
  HoldPhotoProjection,
  HoldPhotosResponse,
  HoldSummary,
  JobInfo,
  NewPhotoTransfer,
  PhotoManualPoint,
  PhotosResponse,
  PhotoTransferAddedResponse,
  PhotoTransferDeletedResponse,
  PhotoTransferList,
  PhotoTransferReapplyResponse,
  PhotoUploadResponse,
  ReconMeshResponse,
  RegionOperationResponse,
  SessionDetail,
  SessionSummary,
  SmoothingOverview,
  SmoothingPatch,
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
  // Levigature (quadro unico) e mesh esatta di recon.ply.
  smoothing: (id: string, hid: number, metrics = false) => request<SmoothingOverview>('GET', `/api/sessions/${enc(id)}/holds/${hid}/smoothing?metrics=${metrics}`),
  patchSmoothing: (id: string, hid: number, body: SmoothingPatch) =>
    request<SmoothingOverview>('PATCH', `/api/sessions/${enc(id)}/holds/${hid}/smoothing?metrics=false`, body),
  reconMesh: (id: string, hid: number) => request<ReconMeshResponse>('GET', `/api/sessions/${enc(id)}/holds/${hid}/recon-mesh`),

  // Foto della sessione.
  photos: (id: string) => request<PhotosResponse>('GET', `/api/sessions/${enc(id)}/photos`),
  deletePhoto: (id: string, pid: string) => request<PhotosResponse>('DELETE', `/api/sessions/${enc(id)}/photos/${enc(pid)}`),
  /** Indirizzo dell'immagine di una foto: anteprima (lato lungo 1600) o originale. */
  photoImageUrl: (id: string, pid: string, size: 'preview' | 'full') => `/api/sessions/${enc(id)}/photos/${enc(pid)}/image?size=${size}`,
  alignPhotos: (id: string, body: { photoIds?: string[]; realign?: boolean } = {}) => request<{ job: JobInfo }>('POST', `/api/sessions/${enc(id)}/photos/align`, body),
  alignPhotoManually: (id: string, pid: string, points: PhotoManualPoint[]) =>
    request<{ job: JobInfo }>('POST', `/api/sessions/${enc(id)}/photos/${enc(pid)}/align-manual`, { points }),
  /** Caricamento multipart di una o più foto (201; 422 se nessuna è valida, con gli errori per file). */
  async uploadPhotos(id: string, files: readonly File[]): Promise<PhotoUploadResponse> {
    const form = new FormData();
    for (const file of files) form.append('files', file, file.name);
    let response: Response;
    try {
      response = await fetch(`/api/sessions/${enc(id)}/photos`, { method: 'POST', body: form });
    } catch {
      throw new ApiError(0, 'Servizio non raggiungibile: avvia HoldsSplitter.Api sulla porta 5090.');
    }
    const data = (await response.json().catch(() => null)) as (PhotoUploadResponse & { error?: string }) | null;
    if (response.status === 422 && data?.errors) return { added: [], errors: data.errors };
    if (!response.ok) throw new ApiError(response.status, data?.error ?? `Errore ${response.status}`);
    return { added: data?.added ?? [], errors: data?.errors ?? [] };
  },

  // Presa ↔ foto e riporti dalla foto.
  holdPhotos: (id: string, hid: number) => request<HoldPhotosResponse>('GET', `/api/sessions/${enc(id)}/holds/${hid}/photos`),
  holdProjection: (id: string, hid: number, pid: string) => request<HoldPhotoProjection>('GET', `/api/sessions/${enc(id)}/holds/${hid}/photos/${enc(pid)}/projection`),
  transfers: (id: string, hid: number) => request<PhotoTransferList>('GET', `/api/sessions/${enc(id)}/holds/${hid}/photo-transfers`),
  addTransfer: (id: string, hid: number, body: NewPhotoTransfer) =>
    request<PhotoTransferAddedResponse>('POST', `/api/sessions/${enc(id)}/holds/${hid}/photo-transfers`, body),
  deleteTransfer: (id: string, hid: number, rid: string) =>
    request<PhotoTransferDeletedResponse>('DELETE', `/api/sessions/${enc(id)}/holds/${hid}/photo-transfers/${enc(rid)}`),
  reapplyTransfers: (id: string, hid: number, body: { updateCameras?: boolean; zonesBase?: 'auto' | 'grip' | 'proposta' }) =>
    request<PhotoTransferReapplyResponse>('POST', `/api/sessions/${enc(id)}/holds/${hid}/photo-transfers/reapply`, body),
  appearance: (id: string, hid: number) => request<HoldAppearance>('GET', `/api/sessions/${enc(id)}/holds/${hid}/appearance`),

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
