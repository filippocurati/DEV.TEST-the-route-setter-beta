/**
 * Web Worker della levigatura della presa: prepara la mesh una volta (<code>prepareHoldSmoothing</code>) e calcola la
 * levigatura a ogni richiesta (<code>applyHoldSmoothing</code>), senza bloccare la pagina (fino a ~0,5 s al livello
 * 100 sulle prese pesanti). Stesse funzioni, quindi stesso risultato al bit del server.
 */
import { applyHoldSmoothing, prepareHoldSmoothing, protectedEdgeVertices, type HoldSmoothingContext } from './holdSmoothing';
import { areaMaskFlags, type SmoothingRequest, type SmoothingWorkerMessage, type SmoothingWorkerReply } from './smoothingProtocol';

/** Ambito del worker (tipi minimi: il progetto compila con le librerie del DOM). */
const scope = self as unknown as {
  postMessage(message: unknown, transfer: Transferable[]): void;
  onmessage: ((event: MessageEvent<SmoothingWorkerMessage>) => void) | null;
};
let context: HoldSmoothingContext | null = null;
let positions: Float32Array | null = null;
let meshKey = '';

function reply(message: SmoothingWorkerReply, transfer: Transferable[] = []): void {
  scope.postMessage(message, transfer);
}

scope.onmessage = (event: MessageEvent<SmoothingWorkerMessage>) => {
  const message = event.data;
  if (message.type === 'prepare') {
    try {
      const started = performance.now();
      positions = message.positions;
      context = prepareHoldSmoothing(message.positions, message.triangles, message.fixedBelowZMm);
      meshKey = message.key;
      reply({ type: 'prepared', key: meshKey, ms: performance.now() - started });
    } catch (error) {
      reply({ type: 'error', id: -1, message: error instanceof Error ? error.message : String(error) });
    }
    return;
  }
  const request: SmoothingRequest = message.request;
  try {
    if (!context || !positions || message.key !== meshKey) throw new Error('Mesh della presa non preparata.');
    const started = performance.now();
    const result = applyHoldSmoothing(context, { level: request.level, edgeSensitivity: request.edgeSensitivity, strokes: request.strokes });
    const edges = request.withEdges ? protectedEdgeVertices(context, request.edgeSensitivity) : null;
    const area = request.strokes.length > 0 ? areaMaskFlags(positions, request.strokes) : null;
    const transfer: Transferable[] = [];
    if (result.positions) transfer.push(result.positions.buffer);
    if (edges) transfer.push(edges.buffer);
    if (area) transfer.push(area.buffer);
    reply({ type: 'result', id: message.id, positions: result.positions, metrics: result.metrics, edges, area, ms: performance.now() - started }, transfer);
  } catch (error) {
    reply({ type: 'error', id: message.id, message: error instanceof Error ? error.message : String(error) });
  }
};
