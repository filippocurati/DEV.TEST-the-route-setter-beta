import { imageRowOfCell, type RasterGrid } from './coords';

/**
 * Colore vivace e stabile di una regione: stessa formula del server (<code>RasterImages.RegionColor</code>),
 * così i colori coincidono con l'immagine <code>labels-preview.png</code>.
 */
export function regionColor(id: number): [number, number, number] {
  const hue = (id * 0.6180339887) % 1.0;
  return hsvToRgb(hue, 0.85, 1.0);
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const [r, g, b] = [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
    [v, p, q],
  ][((i % 6) + 6) % 6];
  return [Math.trunc(r * 255), Math.trunc(g * 255), Math.trunc(b * 255)];
}

/** Opzioni del disegno delle regioni. */
export interface OverlayOptions {
  /** Regioni selezionate: riempimento più coprente. */
  selected?: ReadonlySet<number>;
  /** Opacità del riempimento, 0–255. */
  fillAlpha?: number;
  /** Opacità del riempimento delle regioni selezionate, 0–255. */
  selectedAlpha?: number;
}

/**
 * Pixel RGBA (W×H, riga 0 in alto = j = H−1) che colorano le regioni: riempimento semitrasparente e bordo pieno.
 * Si ricalcola solo quando cambiano etichette o selezione; zoom e spostamento ridisegnano soltanto l'immagine.
 */
export function labelsToRgba(grid: RasterGrid, labels: Uint16Array, options: OverlayOptions = {}): Uint8ClampedArray {
  const { width: w, height: h } = grid;
  if (labels.length !== w * h) {
    throw new Error(`Etichette di ${labels.length} celle, attese ${w * h}.`);
  }
  const fill = options.fillAlpha ?? 90;
  const selectedFill = options.selectedAlpha ?? 170;
  const selected = options.selected ?? new Set<number>();
  const out = new Uint8ClampedArray(w * h * 4);
  const palette = new Map<number, [number, number, number]>();
  for (let j = 0; j < h; j++) {
    const row = imageRowOfCell(grid, j);
    for (let i = 0; i < w; i++) {
      const label = labels[j * w + i];
      if (label === 0) {
        continue;
      }
      let color = palette.get(label);
      if (!color) {
        color = regionColor(label);
        palette.set(label, color);
      }
      const boundary =
        (i > 0 && labels[j * w + i - 1] !== label) ||
        (i < w - 1 && labels[j * w + i + 1] !== label) ||
        (j > 0 && labels[(j - 1) * w + i] !== label) ||
        (j < h - 1 && labels[(j + 1) * w + i] !== label) ||
        i === 0 || j === 0 || i === w - 1 || j === h - 1;
      const isSelected = selected.has(label);
      const pixel = (row * w + i) * 4;
      if (boundary) {
        const dark = isSelected ? 0 : 0.35;
        out[pixel] = isSelected ? 255 : color[0] * dark;
        out[pixel + 1] = isSelected ? 255 : color[1] * dark;
        out[pixel + 2] = isSelected ? 255 : color[2] * dark;
        out[pixel + 3] = 255;
      } else {
        out[pixel] = color[0];
        out[pixel + 1] = color[1];
        out[pixel + 2] = color[2];
        out[pixel + 3] = isSelected ? selectedFill : fill;
      }
    }
  }
  return out;
}

/** Etichetta della cella (i, j), oppure 0 se fuori dal raster. */
export function labelAt(grid: RasterGrid, labels: Uint16Array, i: number, j: number): number {
  if (i < 0 || j < 0 || i >= grid.width || j >= grid.height) {
    return 0;
  }
  return labels[j * grid.width + i];
}
