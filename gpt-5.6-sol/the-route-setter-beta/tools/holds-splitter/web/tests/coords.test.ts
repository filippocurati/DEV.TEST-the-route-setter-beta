import { describe, expect, it } from 'vitest';
import {
  cellCenter,
  cellIndex,
  centerOn,
  fitView,
  imageRowOfCell,
  imageToPanel,
  panelToCell,
  panelToImage,
  panelToScreen,
  screenToPanel,
  zoomAt,
  type RasterGrid,
  type ViewTransform,
} from '../src/identify/coords';

const grid: RasterGrid = { width: 2400, height: 1150, cellMm: 0.5 };
const view: ViewTransform = { zoom: 0.4, offsetX: 30, offsetY: 12 };

describe('convenzione della vista dall\'alto (§5.2)', () => {
  it('X verso destra, Y verso l\'alto: l\'angolo (0,0) del pannello è in basso a sinistra dell\'immagine', () => {
    expect(panelToImage(grid, { x: 0, y: 0 })).toEqual({ x: 0, y: 1150 });
    expect(panelToImage(grid, { x: 1200, y: 575 })).toEqual({ x: 2400, y: 0 });
  });

  it('la riga 0 dell\'immagine corrisponde a j = H−1', () => {
    expect(imageRowOfCell(grid, grid.height - 1)).toBe(0);
    expect(imageRowOfCell(grid, 0)).toBe(grid.height - 1);
    // Il centro della cella (i, j) cade nella riga dell'immagine H−1−j.
    const center = panelToImage(grid, cellCenter(grid, { i: 7, j: 3 }));
    expect(Math.floor(center.y)).toBe(imageRowOfCell(grid, 3));
    expect(Math.floor(center.x)).toBe(7);
  });

  it('un punto più in alto sul pannello è più in alto sullo schermo, uno più a destra è più a destra (nessuna specchiatura)', () => {
    const low = panelToScreen(grid, view, { x: 100, y: 50 });
    const high = panelToScreen(grid, view, { x: 100, y: 400 });
    const right = panelToScreen(grid, view, { x: 900, y: 50 });
    expect(high.y).toBeLessThan(low.y);
    expect(right.x).toBeGreaterThan(low.x);
    // Orientamento conservato: il giro (basso-sinistra, basso-destra, alto) è antiorario nel pannello e
    // diventa orario sullo schermo, che ha Y verso il basso: area con segno opposto, stessa forma.
    const area = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) =>
      (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const pa = { x: 100, y: 50 };
    const pb = { x: 900, y: 50 };
    const pc = { x: 100, y: 400 };
    expect(Math.sign(area(pa, pb, pc))).toBe(1);
    expect(Math.sign(area(panelToScreen(grid, view, pa), panelToScreen(grid, view, pb), panelToScreen(grid, view, pc)))).toBe(-1);
  });

  it('schermo ↔ pannello sono una l\'inversa dell\'altra', () => {
    for (const point of [{ x: 0, y: 0 }, { x: 123.25, y: 456.5 }, { x: 1199.9, y: 0.1 }, { x: -20, y: 600 }]) {
      const back = screenToPanel(grid, view, panelToScreen(grid, view, point));
      expect(back.x).toBeCloseTo(point.x, 9);
      expect(back.y).toBeCloseTo(point.y, 9);
      const image = imageToPanel(grid, panelToImage(grid, point));
      expect(image.x).toBeCloseTo(point.x, 9);
      expect(image.y).toBeCloseTo(point.y, 9);
    }
  });
});

describe('celle del raster', () => {
  it('copre X in [i·cell, (i+1)·cell) e Y in [j·cell, (j+1)·cell), indice j·W + i', () => {
    expect(panelToCell(grid, { x: 0, y: 0 })).toEqual({ i: 0, j: 0 });
    expect(panelToCell(grid, { x: 0.49, y: 0.5 })).toEqual({ i: 0, j: 1 });
    expect(panelToCell(grid, { x: 1199.99, y: 574.99 })).toEqual({ i: 2399, j: 1149 });
    expect(cellIndex(grid, { i: 5, j: 2 })).toBe(2 * 2400 + 5);
  });

  it('fuori dal raster non c\'è cella', () => {
    expect(panelToCell(grid, { x: -0.01, y: 10 })).toBeNull();
    expect(panelToCell(grid, { x: 10, y: 575 })).toBeNull();
    expect(panelToCell(grid, { x: 1200, y: 10 })).toBeNull();
  });

  it('un clic sullo schermo seleziona la cella sotto il cursore', () => {
    // Cella (10, 1140): in alto a sinistra dell'immagine.
    const screen = panelToScreen(grid, view, cellCenter(grid, { i: 10, j: 1140 }));
    expect(screen.y).toBeLessThan(view.offsetY + 20 * view.zoom);
    expect(panelToCell(grid, screenToPanel(grid, view, screen))).toEqual({ i: 10, j: 1140 });
  });
});

describe('zoom e adattamento', () => {
  it('adatta il raster alla tela e lo centra', () => {
    const fitted = fitView(grid, 1000, 600, 20);
    expect(fitted.zoom).toBeCloseTo(960 / 2400, 9);
    expect(fitted.offsetX).toBeCloseTo(20, 9);
    expect(fitted.offsetY + grid.height * fitted.zoom / 2).toBeCloseTo(300, 9);
  });

  it('lo zoom lascia fermo il punto sotto il cursore', () => {
    const cursor = { x: 412, y: 233 };
    const before = screenToPanel(grid, view, cursor);
    const zoomed = zoomAt(view, cursor, 2.5);
    expect(zoomed.zoom).toBeCloseTo(1, 9);
    const after = screenToPanel(grid, zoomed, cursor);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });

  it('centra una regione nella tela', () => {
    const centered = centerOn(grid, view, [100, 200, 140, 260], 800, 600);
    const middle = panelToScreen(grid, centered, { x: 120, y: 230 });
    expect(middle.x).toBeCloseTo(400, 9);
    expect(middle.y).toBeCloseTo(300, 9);
  });
});
