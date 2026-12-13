import { describe, expect, it } from 'vitest';
import {
  addRequest,
  cleanPoints,
  cornersRequest,
  deleteRequest,
  mergeRequest,
  orderAroundCenter,
  polygonArea,
  recomputeRequest,
  scaleMeasureRequest,
  splitRequest,
} from '../src/identify/requests';

describe('richieste delle operazioni sulle regioni (§6.6)', () => {
  it('unisci: almeno due regioni distinte, ordinate', () => {
    expect(mergeRequest([5, 3, 5])).toEqual({ ok: true, body: { op: 'merge', ids: [3, 5] } });
    expect(mergeRequest([4]).ok).toBe(false);
    expect(mergeRequest(new Set<number>()).ok).toBe(false);
  });

  it('dividi: una regione e una spezzata di almeno due punti, senza duplicati del doppio clic', () => {
    const built = splitRequest(12, [{ x: 10, y: 5 }, { x: 10, y: 5 }, { x: 10.004, y: 40.123456 }]);
    expect(built).toEqual({ ok: true, body: { op: 'split', id: 12, points: [{ x: 10, y: 5 }, { x: 10, y: 40.12 }] } });
    expect(splitRequest(null, [{ x: 0, y: 0 }, { x: 1, y: 1 }]).ok).toBe(false);
    expect(splitRequest(3, [{ x: 0, y: 0 }, { x: 0, y: 0 }]).ok).toBe(false);
  });

  it('elimina: una regione', () => {
    expect(deleteRequest(8)).toEqual({ ok: true, body: { op: 'delete', id: 8 } });
    expect(deleteRequest(null).ok).toBe(false);
  });

  it('aggiungi: poligono di almeno tre vertici con area, nuova regione o estensione', () => {
    const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 0, y: 0 }];
    expect(addRequest(square, null)).toEqual({ ok: true, body: { op: 'add', points: square.slice(0, 4) } });
    expect(addRequest(square, 4)).toEqual({ ok: true, body: { op: 'add', points: square.slice(0, 4), targetId: 4 } });
    expect(addRequest([{ x: 0, y: 0 }, { x: 1, y: 1 }], null).ok).toBe(false);
    expect(addRequest([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }], null).ok).toBe(false);
  });

  it('ricalcola: parametri validi', () => {
    expect(recomputeRequest({ minHeightMm: 5, minAreaMm2: 250, openingMm: 0 })).toEqual({
      ok: true,
      body: { op: 'recompute', parameters: { minHeightMm: 5, minAreaMm2: 250, openingMm: 0 } },
    });
    expect(recomputeRequest({ minHeightMm: 0, minAreaMm2: 250, openingMm: 1 }).ok).toBe(false);
    expect(recomputeRequest({ minHeightMm: 4, minAreaMm2: Number.NaN, openingMm: 1 }).ok).toBe(false);
  });

  it('i punti non finiti vengono scartati', () => {
    expect(cleanPoints([{ x: Number.NaN, y: 1 }, { x: 1, y: 2 }])).toEqual([{ x: 1, y: 2 }]);
  });
});

describe('richieste di correzione del pannello (§6.2, §6.3)', () => {
  it('quattro angoli in qualsiasi ordine diventano un giro antiorario', () => {
    const built = cornersRequest([{ x: 1200, y: 560 }, { x: 0, y: 0 }, { x: 0, y: 560 }, { x: 1200, y: 0 }]);
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.body.corners).toEqual([{ x: 0, y: 0 }, { x: 1200, y: 0 }, { x: 1200, y: 560 }, { x: 0, y: 560 }]);
    }
    expect(cornersRequest([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]).ok).toBe(false);
    expect(cornersRequest([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }, { x: 0, y: 5 }]).ok).toBe(false);
  });

  it('misura: due punti distinti e una distanza positiva', () => {
    expect(scaleMeasureRequest({ x: 0, y: 0 }, { x: 100, y: 0 }, 98.5)).toEqual({
      ok: true,
      body: { scaleMeasure: { a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, distanceMm: 98.5 } },
    });
    expect(scaleMeasureRequest({ x: 0, y: 0 }, null, 10).ok).toBe(false);
    expect(scaleMeasureRequest({ x: 0, y: 0 }, { x: 0.5, y: 0 }, 10).ok).toBe(false);
    expect(scaleMeasureRequest({ x: 0, y: 0 }, { x: 50, y: 0 }, 0).ok).toBe(false);
  });

  it('area e ordinamento', () => {
    expect(polygonArea([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }])).toBe(6);
    expect(orderAroundCenter([{ x: 1, y: 1 }, { x: -1, y: -1 }, { x: 1, y: -1 }, { x: -1, y: 1 }])).toEqual([
      { x: -1, y: -1 },
      { x: 1, y: -1 },
      { x: 1, y: 1 },
      { x: -1, y: 1 },
    ]);
  });
});
