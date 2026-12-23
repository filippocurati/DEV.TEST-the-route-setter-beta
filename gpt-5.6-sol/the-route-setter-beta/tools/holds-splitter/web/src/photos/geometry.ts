/**
 * Geometria del contorno tracciato sulla foto e conversioni di coordinate (logica pura, senza DOM).
 *
 * Convenzioni (README, "Foto e riporti dalla foto"):
 * - pixel della foto (<code>photoPx</code>): piena risoluzione dopo l'orientamento EXIF, origine nel centro del pixel in
 *   alto a sinistra (convenzione OpenCV), u verso destra, v verso il basso;
 * - coordinate continue dell'immagine (quelle delle tele): il pixel i copre [i, i+1), quindi
 *   <code>photoPx = continua · scala − 0,5</code>, dove la scala è (lato a piena risoluzione / lato dell'immagine
 *   mostrata): 1 per l'originale, larghezza / larghezza dell'anteprima per l'anteprima;
 * - ortofoto del pannello: il pixel intero (u, v) ha centro x = (u + 0,5)·cella, y = (altezza − 0,5 − v)·cella, cioè
 *   la stessa conversione continua di <code>identify/coords.ts</code> (x = u_c·cella, y = (H − v_c)·cella).
 */

export type Vec2 = [number, number];

/** Da coordinate continue dell'immagine mostrata a pixel della foto a piena risoluzione. */
export function continuousToPhotoPx(point: Vec2, scale = 1): Vec2 {
  return [point[0] * scale - 0.5, point[1] * scale - 0.5];
}

/** Da pixel della foto a piena risoluzione a coordinate continue dell'immagine mostrata. */
export function photoPxToContinuous(point: readonly number[], scale = 1): Vec2 {
  return [(point[0] + 0.5) / scale, (point[1] + 0.5) / scale];
}

/** Centro del pixel intero (u, v) dell'ortofoto nel riferimento del pannello (mm). */
export function orthoPixelToPanelMm(u: number, v: number, grid: { height: number; cellMm: number }): Vec2 {
  return [(u + 0.5) * grid.cellMm, (grid.height - 0.5 - v) * grid.cellMm];
}

/** Trasformazione da coordinate continue dell'immagine allo schermo (come <code>identify/coords.ts</code>). */
export interface ImageView {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export const MIN_IMAGE_ZOOM = 0.01;
export const MAX_IMAGE_ZOOM = 64;

function clampZoom(zoom: number): number {
  return Math.min(MAX_IMAGE_ZOOM, Math.max(MIN_IMAGE_ZOOM, zoom));
}

export function imageToScreen(view: ImageView, point: readonly number[]): Vec2 {
  return [view.offsetX + point[0] * view.zoom, view.offsetY + point[1] * view.zoom];
}

export function screenToImage(view: ImageView, point: readonly number[]): Vec2 {
  return [(point[0] - view.offsetX) / view.zoom, (point[1] - view.offsetY) / view.zoom];
}

/** Vista che mostra il rettangolo [x0, y0, x1, y1] (coordinate continue) centrato nella tela, con un margine in pixel. */
export function fitRect(rect: readonly number[], canvasWidth: number, canvasHeight: number, margin = 16): ImageView {
  const [x0, y0, x1, y1] = rect;
  const width = Math.max(1e-6, x1 - x0);
  const height = Math.max(1e-6, y1 - y0);
  const zoom = clampZoom(Math.min((canvasWidth - 2 * margin) / width, (canvasHeight - 2 * margin) / height));
  return { zoom, offsetX: canvasWidth / 2 - ((x0 + x1) / 2) * zoom, offsetY: canvasHeight / 2 - ((y0 + y1) / 2) * zoom };
}

/** Rettangolo della presa (<code>holdRectPx</code>, pixel della foto) in coordinate continue dell'originale. */
export function holdRectToContinuous(rect: readonly number[]): number[] {
  return [rect[0] + 0.5, rect[1] + 0.5, rect[2] + 0.5, rect[3] + 0.5];
}

/** Zoom attorno a un punto dello schermo, che resta fermo sotto il cursore. */
export function zoomImageAt(view: ImageView, screen: readonly number[], factor: number): ImageView {
  const zoom = clampZoom(view.zoom * factor);
  const image = screenToImage(view, screen);
  return { zoom, offsetX: screen[0] - image[0] * zoom, offsetY: screen[1] - image[1] * zoom };
}

/** Area con segno del poligono (positiva se antiorario con y verso l'alto). */
export function polygonArea(points: readonly (readonly number[])[]): number {
  let area = 0;
  for (let k = 0; k < points.length; k++) {
    const a = points[k];
    const b = points[(k + 1) % points.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}

/** Punto dentro il poligono (regola pari-dispari). */
export function pointInPolygon(x: number, y: number, points: readonly (readonly number[])[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i][0];
    const yi = points[i][1];
    const xj = points[j][0];
    const yj = points[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function orientation(a: readonly number[], b: readonly number[], c: readonly number[]): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** Vero se i segmenti a–b e c–d si incrociano propriamente (estremi comuni esclusi). */
export function segmentsCross(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]): boolean {
  const d1 = orientation(c, d, a);
  const d2 = orientation(c, d, b);
  const d3 = orientation(a, b, c);
  const d4 = orientation(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Vero se il poligono chiuso ha lati che si incrociano. */
export function polygonSelfIntersects(points: readonly (readonly number[])[]): boolean {
  const n = points.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      // Lati adiacenti (anche l'ultimo con il primo) condividono un estremo.
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsCross(a, b, points[j], points[(j + 1) % n])) return true;
    }
  }
  return false;
}

/** Distanza del punto p dal segmento a–b e parametro della proiezione (0–1). */
export function distanceToSegment(p: readonly number[], a: readonly number[], b: readonly number[]): { distance: number; t: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length2 = dx * dx + dy * dy;
  let t = length2 > 0 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2 : 0;
  t = Math.max(0, Math.min(1, t));
  const x = a[0] + t * dx - p[0];
  const y = a[1] + t * dy - p[1];
  return { distance: Math.hypot(x, y), t };
}

/** Indice del vertice più vicino entro <code>maxDistance</code>, oppure −1. */
export function nearestVertex(points: readonly (readonly number[])[], p: readonly number[], maxDistance: number): number {
  let best = -1;
  let bestDistance = maxDistance;
  points.forEach((point, index) => {
    const distance = Math.hypot(point[0] - p[0], point[1] - p[1]);
    if (distance <= bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

/** Lato più vicino entro <code>maxDistance</code> (indice del primo estremo; con <code>closed</code> anche l'ultimo lato), oppure −1. */
export function nearestEdge(points: readonly (readonly number[])[], p: readonly number[], maxDistance: number, closed: boolean): number {
  let best = -1;
  let bestDistance = maxDistance;
  const edges = closed ? points.length : points.length - 1;
  for (let i = 0; i < edges; i++) {
    const { distance } = distanceToSegment(p, points[i], points[(i + 1) % points.length]);
    if (distance <= bestDistance) {
      best = i;
      bestDistance = distance;
    }
  }
  return best;
}

/** Stato del contorno (per "annulla"). */
interface ContourState {
  points: Vec2[];
  closed: boolean;
}

/**
 * Contorno sulla foto con modifica dei vertici e "annulla": aggiungi un vertice, chiudi (clic sul primo vertice o
 * doppio clic), sposta (un trascinamento è un solo passo di "annulla"), inserisci su un lato, togli, ricomincia.
 * Coordinate in pixel della foto a piena risoluzione.
 */
export class ContourEditor {
  private state: ContourState = { points: [], closed: false };
  private readonly history: ContourState[] = [];
  private dragging = false;

  get points(): readonly Vec2[] {
    return this.state.points;
  }

  get closed(): boolean {
    return this.state.closed;
  }

  get undoDepth(): number {
    return this.history.length;
  }

  private push(): void {
    this.history.push({ points: this.state.points.map((p) => [p[0], p[1]] as Vec2), closed: this.state.closed });
    if (this.history.length > 200) this.history.shift();
  }

  /** Aggiunge un vertice in coda (solo se il contorno è aperto). */
  add(point: Vec2): boolean {
    if (this.state.closed) return false;
    this.push();
    this.state.points.push([point[0], point[1]]);
    return true;
  }

  /** Chiude il contorno (servono almeno 3 vertici). */
  close(): boolean {
    if (this.state.closed || this.state.points.length < 3) return false;
    this.push();
    this.state.closed = true;
    return true;
  }

  /** Inizio di un trascinamento: un solo passo di "annulla" per tutto il movimento. */
  beginMove(): void {
    if (!this.dragging) {
      this.push();
      this.dragging = true;
    }
  }

  /** Sposta un vertice (dentro un trascinamento, o come passo singolo). */
  move(index: number, point: Vec2): void {
    if (index < 0 || index >= this.state.points.length) return;
    if (!this.dragging) this.push();
    this.state.points[index] = [point[0], point[1]];
  }

  endMove(): void {
    this.dragging = false;
  }

  /** Inserisce un vertice dopo l'indice indicato (su un lato). */
  insertAfter(index: number, point: Vec2): void {
    this.push();
    this.state.points.splice(index + 1, 0, [point[0], point[1]]);
  }

  /** Toglie un vertice; un contorno chiuso con meno di 3 vertici si riapre. */
  remove(index: number): void {
    if (index < 0 || index >= this.state.points.length) return;
    this.push();
    this.state.points.splice(index, 1);
    if (this.state.points.length < 3) this.state.closed = false;
  }

  /** Ricomincia (annullabile). */
  clear(): void {
    if (this.state.points.length === 0) return;
    this.push();
    this.state = { points: [], closed: false };
  }

  /** Sostituisce il contorno (ad es. per riprendere quello di un riporto). */
  replace(points: readonly (readonly number[])[], closed = true): void {
    this.push();
    this.state = { points: points.map((p) => [p[0], p[1]] as Vec2), closed: closed && points.length >= 3 };
  }

  undo(): boolean {
    const previous = this.history.pop();
    if (!previous) return false;
    this.state = previous;
    this.dragging = false;
    return true;
  }

  /** Problema che impedisce di usare il contorno, oppure null. */
  problem(): string | null {
    const points = this.state.points;
    if (points.length < 3) return 'Traccia il contorno sulla foto: almeno 3 vertici.';
    if (!this.state.closed) return 'Chiudi il contorno: clic sul primo vertice o doppio clic.';
    if (Math.abs(polygonArea(points)) < 4) return 'Il contorno racchiude un\'area nulla.';
    if (polygonSelfIntersects(points)) return 'Il contorno si incrocia: sposta i vertici in modo che i lati non si taglino.';
    return null;
  }
}
