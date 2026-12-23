/**
 * Levigatura della presa nel browser senza bloccare la pagina: un Web Worker (<code>smoothingWorker.ts</code>) prepara
 * la mesh esatta di <code>recon.ply</code> una volta e calcola la levigatura a ogni richiesta. Le richieste arrivate
 * mentre il worker lavora si accodano e vince l'ultima (il potenziometro si muove liberamente; le posizioni intermedie
 * scartate risolvono <code>null</code>). Se il browser non ha i worker, il calcolo avviene nella pagina.
 */
import { api } from '../api/client';
import type { BrushStroke, HoldSummary, ReconMeshResponse } from '../api/types';
import { applyHoldSmoothing, decodeReconMesh, prepareHoldSmoothing, protectedEdgeVertices, type HoldSmoothingContext, type HoldSmoothingMetrics } from './holdSmoothing';
import { areaMaskFlags, type SmoothingOutcome, type SmoothingRequest, type SmoothingWorkerMessage, type SmoothingWorkerReply } from './smoothingProtocol';

export type { SmoothingOutcome, SmoothingRequest } from './smoothingProtocol';
export { areaMaskFlags } from './smoothingProtocol';

/**
 * Coda in cui vince l'ultima richiesta: <code>submit</code> dice se partire subito; mentre una richiesta è in corso le
 * nuove sostituiscono quella in attesa (restituita come scartata); <code>finish</code> restituisce la prossima da
 * eseguire, se c'è.
 */
export class LatestRequestQueue<T> {
  private running = false;
  private waiting: T | null = null;

  /** Accoda: <code>start</code> vero se si può eseguire subito; <code>dropped</code> la richiesta in attesa sostituita. */
  submit(item: T): { start: boolean; dropped: T | null } {
    if (!this.running) {
      this.running = true;
      return { start: true, dropped: null };
    }
    const dropped = this.waiting;
    this.waiting = item;
    return { start: false, dropped };
  }

  /** Fine della richiesta in corso: la prossima da eseguire (resta "in corso") o null (la coda si ferma). */
  finish(): T | null {
    const next = this.waiting;
    this.waiting = null;
    this.running = next !== null;
    return next;
  }

  /** Vero se una richiesta è in corso. */
  get busy(): boolean {
    return this.running;
  }
}

interface Pending {
  id: number;
  request: SmoothingRequest;
  resolve: (outcome: SmoothingOutcome | null) => void;
  reject: (error: Error) => void;
}

/** Mesh esatta di recon.ply decodificata. */
export interface ReconMesh {
  key: string;
  positions: Float32Array;
  triangles: Uint32Array;
  fixedBelowZMm: number;
}

/** Decodifica la risposta di <code>GET …/recon-mesh</code>. */
export function reconMeshFrom(response: ReconMeshResponse): ReconMesh {
  const { positions, triangles } = decodeReconMesh(response);
  return { key: response.reconFingerprint, positions, triangles, fixedBelowZMm: response.fixedBelowZMm };
}

/** Levigatura della presa su una mesh, in un Web Worker (o nella pagina se i worker non ci sono). */
export class HoldSmoothingService {
  private worker: Worker | null = null;
  private local: HoldSmoothingContext | null = null;
  private localPositions: Float32Array | null = null;
  private readonly queue = new LatestRequestQueue<Pending>();
  private current: Pending | null = null;
  private nextId = 1;
  private ready: Promise<void>;
  private disposed = false;
  /** Durata della preparazione, ms. */
  prepareMs = 0;

  constructor(private readonly mesh: ReconMesh) {
    this.ready = this.start();
  }

  private start(): Promise<void> {
    if (typeof Worker === 'undefined') {
      const started = performance.now();
      this.local = prepareHoldSmoothing(this.mesh.positions, this.mesh.triangles, this.mesh.fixedBelowZMm);
      this.localPositions = this.mesh.positions;
      this.prepareMs = performance.now() - started;
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL('./smoothingWorker.ts', import.meta.url), { type: 'module' });
      this.worker = worker;
      worker.onmessage = (event: MessageEvent<SmoothingWorkerReply>) => {
        const reply = event.data;
        if (reply.type === 'prepared') {
          this.prepareMs = reply.ms;
          resolve();
          return;
        }
        if (reply.type === 'error' && reply.id === -1) {
          reject(new Error(reply.message));
          return;
        }
        const pending = this.current;
        this.current = null;
        if (pending && reply.id === pending.id) {
          if (reply.type === 'error') pending.reject(new Error(reply.message));
          else pending.resolve({ positions: reply.positions, metrics: reply.metrics, edges: reply.edges, area: reply.area, ms: reply.ms });
        }
        this.runNext(this.queue.finish());
      };
      worker.onerror = (event) => {
        const error = new Error(event.message || 'Errore del calcolo della levigatura.');
        reject(error);
        this.current?.reject(error);
        this.current = null;
      };
      // Copie: il worker tiene le sue posizioni, la pagina le sue.
      worker.postMessage({ type: 'prepare', key: this.mesh.key, positions: this.mesh.positions.slice(), triangles: this.mesh.triangles.slice(), fixedBelowZMm: this.mesh.fixedBelowZMm } satisfies SmoothingWorkerMessage);
    });
  }

  /** Attende la preparazione della mesh. */
  whenReady(): Promise<void> {
    return this.ready;
  }

  /** Chiede una levigatura: risolve con l'esito, o null se nel frattempo è arrivata una richiesta più recente. */
  async smooth(request: SmoothingRequest): Promise<SmoothingOutcome | null> {
    await this.ready;
    if (this.disposed) return null;
    return new Promise<SmoothingOutcome | null>((resolve, reject) => {
      const pending: Pending = { id: this.nextId++, request, resolve, reject };
      const { start, dropped } = this.queue.submit(pending);
      dropped?.resolve(null);
      if (start) this.runNext(pending);
    });
  }

  private runNext(pending: Pending | null): void {
    if (!pending || this.disposed) return;
    this.current = pending;
    if (this.worker) {
      this.worker.postMessage({ type: 'smooth', key: this.mesh.key, id: pending.id, request: pending.request } satisfies SmoothingWorkerMessage);
      return;
    }
    // Senza worker: calcolo nella pagina, dopo aver lasciato disegnare il fotogramma.
    window.setTimeout(() => {
      try {
        const started = performance.now();
        const result = applyHoldSmoothing(this.local!, pending.request);
        const edges = pending.request.withEdges ? protectedEdgeVertices(this.local!, pending.request.edgeSensitivity) : null;
        const area = pending.request.strokes.length > 0 ? areaMaskFlags(this.localPositions!, pending.request.strokes) : null;
        pending.resolve({ positions: result.positions, metrics: result.metrics, edges, area, ms: performance.now() - started });
      } catch (error) {
        pending.reject(error instanceof Error ? error : new Error(String(error)));
      }
      this.current = null;
      this.runNext(this.queue.finish());
    }, 0);
  }

  /** Ferma il worker. */
  dispose(): void {
    this.disposed = true;
    this.worker?.terminate();
    this.worker = null;
    this.current?.resolve(null);
    this.current = null;
  }
}

/** Da mm (recon.ply) a metri (view.glb). */
export function mmToMeters(positions: Float32Array): Float32Array {
  const result = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i++) result[i] = positions[i] / 1000;
  return result;
}

/** Forma levigata di una presa come nell'export: posizioni in metri (o null se la levigatura è spenta) e misure. */
export interface HoldShape {
  positionsM: Float32Array | null;
  metrics: HoldSmoothingMetrics | null;
  /** Chiave della levigatura con cui è stata calcolata. */
  key: string;
}

/**
 * Calcola nel browser la levigatura della presa salvata (livello, sensibilità e tratti dell'area del quadro unico),
 * come fa l'export; null se la presa non la usa. Usa un worker temporaneo.
 */
export async function savedHoldShape(sessionId: string, hold: Pick<HoldSummary, 'id' | 'shapeSmoothing'>): Promise<HoldShape | null> {
  const summary = hold.shapeSmoothing;
  if (!summary || !summary.key || summary.level <= 0) return null;
  const [overview, response] = await Promise.all([api.smoothing(sessionId, hold.id, false), api.reconMesh(sessionId, hold.id)]);
  if (overview.hold.level <= 0) return null;
  const service = new HoldSmoothingService(reconMeshFrom(response));
  try {
    const outcome = await service.smooth({
      level: overview.hold.level,
      edgeSensitivity: overview.hold.edgeSensitivity,
      strokes: overview.hold.strokes,
      withEdges: false,
    });
    return { positionsM: outcome?.positions ? mmToMeters(outcome.positions) : null, metrics: outcome?.metrics ?? null, key: overview.hold.key };
  } finally {
    service.dispose();
  }
}
