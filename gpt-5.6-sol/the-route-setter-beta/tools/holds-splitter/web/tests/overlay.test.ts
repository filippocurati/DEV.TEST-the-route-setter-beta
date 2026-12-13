import { describe, expect, it } from 'vitest';
import type { RasterGrid } from '../src/identify/coords';
import { labelAt, labelsToRgba, regionColor } from '../src/identify/overlay';

describe('regioni colorate', () => {
  // Raster 4×3: la regione 7 occupa la riga j = 0 (in basso), la regione 9 la cella (3, 2) in alto a destra.
  const grid: RasterGrid = { width: 4, height: 3, cellMm: 1 };
  const labels = new Uint16Array([7, 7, 7, 7, 0, 0, 0, 0, 0, 0, 0, 9]);

  it('disegna la riga j = 0 nell\'ultima riga dell\'immagine e j = H−1 nella prima', () => {
    const rgba = labelsToRgba(grid, labels);
    const alpha = (row: number, column: number) => rgba[(row * grid.width + column) * 4 + 3];
    expect([0, 1, 2, 3].map((column) => alpha(2, column) > 0)).toEqual([true, true, true, true]);
    expect([0, 1, 2, 3].map((column) => alpha(1, column))).toEqual([0, 0, 0, 0]);
    expect(alpha(0, 3)).toBeGreaterThan(0);
    expect(alpha(0, 0)).toBe(0);
  });

  it('la selezione rende il riempimento più coprente', () => {
    const big: RasterGrid = { width: 5, height: 5, cellMm: 1 };
    const filled = new Uint16Array(25).fill(3);
    const plain = labelsToRgba(big, filled, { fillAlpha: 90, selectedAlpha: 170 });
    const chosen = labelsToRgba(big, filled, { selected: new Set([3]), fillAlpha: 90, selectedAlpha: 170 });
    const center = (2 * 5 + 2) * 4 + 3;
    expect(plain[center]).toBe(90);
    expect(chosen[center]).toBe(170);
    expect(plain[3]).toBe(255); // bordo pieno
  });

  it('rifiuta etichette di dimensione diversa dal raster', () => {
    expect(() => labelsToRgba(grid, new Uint16Array(5))).toThrow();
  });

  it('legge l\'etichetta di una cella e 0 fuori dal raster', () => {
    expect(labelAt(grid, labels, 0, 0)).toBe(7);
    expect(labelAt(grid, labels, 3, 2)).toBe(9);
    expect(labelAt(grid, labels, 4, 0)).toBe(0);
    expect(labelAt(grid, labels, 0, -1)).toBe(0);
  });

  it('usa gli stessi colori del server (RasterImages.RegionColor)', () => {
    // Stessi valori verificati sul lato C# in RasterImagesColorTests.
    expect(regionColor(1)).toEqual([38, 101, 255]);
    expect(regionColor(2)).toEqual([164, 255, 38]);
    expect(regionColor(37)).toEqual([255, 38, 210]);
  });
});
