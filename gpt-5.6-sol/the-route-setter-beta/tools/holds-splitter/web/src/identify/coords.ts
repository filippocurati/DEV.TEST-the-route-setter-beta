/**
 * Conversioni tra le coordinate dello schermo, dell'immagine, del raster e del pannello (§5.1, §5.2).
 *
 * - Pannello: millimetri, X lungo il lato lungo verso destra, Y lungo il lato corto verso l'alto (vista di fronte, verso −Z).
 * - Raster: cella di colonna i e riga j che copre X in [i·cell, (i+1)·cell) e Y in [j·cell, (j+1)·cell); indice j·W + i.
 * - Immagine: le immagini del server (PNG) hanno la riga 0 in alto, che corrisponde a j = H−1. Coordinate continue
 *   (u, v) in pixel dell'immagine, con v che cresce verso il basso: u = X / cell, v = H − Y / cell.
 * - Schermo: pixel della tela, con zoom e spostamento: sx = offsetX + u·zoom, sy = offsetY + v·zoom.
 *
 * Un errore di segno qui specchierebbe le regioni: tutte le conversioni passano da queste funzioni, verificate dai test.
 */

/** Griglia del raster di analisi. */
export interface RasterGrid {
  width: number;
  height: number;
  cellMm: number;
}

/** Trasformazione dalla vista (immagine) allo schermo. */
export interface ViewTransform {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export interface Point2 {
  x: number;
  y: number;
}

/** Cella del raster. */
export interface Cell {
  i: number;
  j: number;
}

/** Zoom minimo e massimo in pixel dello schermo per pixel dell'immagine. */
export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 40;

/** Da pannello (mm) a immagine (pixel continui, riga 0 in alto). */
export function panelToImage(grid: RasterGrid, point: Point2): Point2 {
  return { x: point.x / grid.cellMm, y: grid.height - point.y / grid.cellMm };
}

/** Da immagine (pixel continui) a pannello (mm). */
export function imageToPanel(grid: RasterGrid, point: Point2): Point2 {
  return { x: point.x * grid.cellMm, y: (grid.height - point.y) * grid.cellMm };
}

/** Da immagine a schermo. */
export function imageToScreen(view: ViewTransform, point: Point2): Point2 {
  return { x: view.offsetX + point.x * view.zoom, y: view.offsetY + point.y * view.zoom };
}

/** Da schermo a immagine. */
export function screenToImage(view: ViewTransform, point: Point2): Point2 {
  return { x: (point.x - view.offsetX) / view.zoom, y: (point.y - view.offsetY) / view.zoom };
}

/** Da schermo a pannello (mm). */
export function screenToPanel(grid: RasterGrid, view: ViewTransform, point: Point2): Point2 {
  return imageToPanel(grid, screenToImage(view, point));
}

/** Da pannello (mm) a schermo. */
export function panelToScreen(grid: RasterGrid, view: ViewTransform, point: Point2): Point2 {
  return imageToScreen(view, panelToImage(grid, point));
}

/** Cella del raster che contiene un punto del pannello, oppure <code>null</code> se il punto è fuori dal raster. */
export function panelToCell(grid: RasterGrid, point: Point2): Cell | null {
  const i = Math.floor(point.x / grid.cellMm);
  const j = Math.floor(point.y / grid.cellMm);
  if (i < 0 || j < 0 || i >= grid.width || j >= grid.height) {
    return null;
  }
  return { i, j };
}

/** Indice di una cella nelle etichette (memorizzazione per righe, §5.2). */
export function cellIndex(grid: RasterGrid, cell: Cell): number {
  return cell.j * grid.width + cell.i;
}

/** Centro di una cella nel riferimento del pannello (mm). */
export function cellCenter(grid: RasterGrid, cell: Cell): Point2 {
  return { x: (cell.i + 0.5) * grid.cellMm, y: (cell.j + 0.5) * grid.cellMm };
}

/** Riga dell'immagine (PNG o tela delle etichette) in cui viene disegnata la riga j del raster. */
export function imageRowOfCell(grid: RasterGrid, j: number): number {
  return grid.height - 1 - j;
}

/** Vista che mostra tutto il raster centrato nella tela, con un margine in pixel. */
export function fitView(grid: RasterGrid, canvasWidth: number, canvasHeight: number, margin = 24): ViewTransform {
  const zoom = clampZoom(Math.min((canvasWidth - 2 * margin) / grid.width, (canvasHeight - 2 * margin) / grid.height));
  return {
    zoom,
    offsetX: (canvasWidth - grid.width * zoom) / 2,
    offsetY: (canvasHeight - grid.height * zoom) / 2,
  };
}

/** Zoom attorno a un punto dello schermo, che resta fermo sotto il cursore. */
export function zoomAt(view: ViewTransform, screen: Point2, factor: number): ViewTransform {
  const zoom = clampZoom(view.zoom * factor);
  const image = screenToImage(view, screen);
  return { zoom, offsetX: screen.x - image.x * zoom, offsetY: screen.y - image.y * zoom };
}

/** Spostamento della vista di (dx, dy) pixel dello schermo. */
export function pan(view: ViewTransform, dx: number, dy: number): ViewTransform {
  return { ...view, offsetX: view.offsetX + dx, offsetY: view.offsetY + dy };
}

/** Vista che centra un rettangolo del pannello (mm: x0, y0, x1, y1) nella tela, senza cambiare lo zoom se ci sta. */
export function centerOn(grid: RasterGrid, view: ViewTransform, boundsMm: number[], canvasWidth: number, canvasHeight: number): ViewTransform {
  const [x0, y0, x1, y1] = boundsMm;
  const widthPx = (x1 - x0) / grid.cellMm;
  const heightPx = (y1 - y0) / grid.cellMm;
  const fits = widthPx * view.zoom <= canvasWidth * 0.8 && heightPx * view.zoom <= canvasHeight * 0.8;
  const zoom = fits ? view.zoom : clampZoom(Math.min((canvasWidth * 0.8) / widthPx, (canvasHeight * 0.8) / heightPx));
  const center = panelToImage(grid, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
  return { zoom, offsetX: canvasWidth / 2 - center.x * zoom, offsetY: canvasHeight / 2 - center.y * zoom };
}

function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}
