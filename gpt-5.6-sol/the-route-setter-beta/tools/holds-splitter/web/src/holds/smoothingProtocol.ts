/** Messaggi tra la pagina e il worker della levigatura della presa (nessuna dipendenza dal DOM). */
import type { HoldSmoothingMetrics } from './holdSmoothing';
import { pointsInStrokes, type BrushStroke } from './strokes';

/** Richiesta di levigatura. */
export interface SmoothingRequest {
  level: number;
  edgeSensitivity: number;
  /** Tratti dell'area (leviga / proteggi), mm nel riferimento della presa. */
  strokes: BrushStroke[];
  /** Vero per avere anche i vertici protetti come spigoli (per mostrarli). */
  withEdges: boolean;
}

/** Esito di una richiesta. */
export interface SmoothingOutcome {
  /** Posizioni levigate in mm (ordine dei vertici di recon.ply = view.glb), null se nulla si muove. */
  positions: Float32Array | null;
  metrics: HoldSmoothingMetrics;
  /** 1 per i vertici fermi come spigoli o fori (se richiesti). */
  edges: Uint8Array | null;
  /** Area: 1 dentro "leviga solo qui", 2 dentro "proteggi qui", 0 altrove (null senza tratti). */
  area: Uint8Array | null;
  /** Durata del calcolo, ms. */
  ms: number;
}

export type SmoothingWorkerMessage =
  | { type: 'prepare'; key: string; positions: Float32Array; triangles: Uint32Array; fixedBelowZMm: number }
  | { type: 'smooth'; key: string; id: number; request: SmoothingRequest };

export type SmoothingWorkerReply =
  | { type: 'prepared'; key: string; ms: number }
  | ({ type: 'result'; id: number } & SmoothingOutcome)
  | { type: 'error'; id: number; message: string };

/** Per ogni vertice (mm) 2 se è in un tratto "proteggi", 1 se è in un tratto "leviga", 0 altrimenti. */
export function areaMaskFlags(positions: ArrayLike<number>, strokes: readonly BrushStroke[]): Uint8Array {
  const smooth = pointsInStrokes(positions, strokes, 'leviga');
  const protect = pointsInStrokes(positions, strokes, 'proteggi');
  const result = new Uint8Array(smooth.length);
  for (let v = 0; v < result.length; v++) result[v] = protect[v] ? 2 : smooth[v] ? 1 : 0;
  return result;
}
