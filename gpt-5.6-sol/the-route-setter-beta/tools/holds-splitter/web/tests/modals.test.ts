import { describe, expect, it } from 'vitest';
import type { HoldPhotoProjection, PhotoCamera, SmoothingOverview } from '../src/api/types';
import { EraserDraft, eraserRadiusFromSlider, eraserSliderFromRadius } from '../src/holds/eraserDraft';
import { mergeAppearance } from '../src/holds/previews';
import { draftChanges, draftFrom, draftPatch, smoothingKnobText, strokeChanges } from '../src/holds/smoothingDraft';
import { LatestRequestQueue } from '../src/holds/smoothingService';
import { groupByMaterial } from '../src/holds/viewer';
import {
  ContourEditor,
  continuousToPhotoPx,
  fitRect,
  imageToScreen,
  nearestEdge,
  nearestVertex,
  orthoPixelToPanelMm,
  photoPxToContinuous,
  pointInPolygon,
  polygonArea,
  polygonSelfIntersects,
  screenToImage,
  zoomImageAt,
} from '../src/photos/geometry';
import { projectPanelPoint, trianglesUnderContour, viewToPanelMm } from '../src/photos/projection';
import { ManualPairs, buildTransferRequest, colorScopes, hexColor, medianColor, parseHexColor, transferAlerts, transferKinds, transferStateLevel, type TransferChoice } from '../src/photos/transfers';
import { orthoContinuousToPanelMm, panelMmToOrthoContinuous } from '../src/screens/photoPanelTab';
import { KNOB_START_DEG, KNOB_SWEEP_DEG, knobAngle, knobValueFromAngle, knobValueFromDrag, knobValueFromKey, knobValueFromWheel, pointerAngle } from '../src/ui/knob';
import { mayClose, nextFocusIndex, pendingRebuildText } from '../src/ui/modal';

describe('geometria del contorno', () => {
  it('converte tra coordinate continue e pixel della foto (centro del pixel = intero)', () => {
    expect(continuousToPhotoPx([0.5, 0.5])).toEqual([0, 0]);
    expect(continuousToPhotoPx([100, 50], 3.9)).toEqual([389.5, 194.5]);
    const back = photoPxToContinuous(continuousToPhotoPx([123.25, 77.5], 3.9), 3.9);
    expect(back[0]).toBeCloseTo(123.25, 9);
    expect(back[1]).toBeCloseTo(77.5, 9);
  });

  it('ortofoto: pixel intero → mm del pannello come identify/coords, e ritorno continuo', () => {
    const grid = { height: 100, cellMm: 2 };
    expect(orthoPixelToPanelMm(0, 99, grid)).toEqual([1, 1]);
    expect(orthoPixelToPanelMm(9, 0, grid)).toEqual([19, 199]);
    // Continuo: x = u·cella, y = (H − v)·cella.
    expect(orthoContinuousToPanelMm([10, 0], grid)).toEqual([20, 200]);
    expect(orthoContinuousToPanelMm([0, 100], grid)).toEqual([0, 0]);
    expect(panelMmToOrthoContinuous(orthoContinuousToPanelMm([12.5, 40.25], grid), grid)).toEqual([12.5, 40.25]);
  });

  it('vista: inquadra un rettangolo, schermo ↔ immagine, zoom attorno al cursore', () => {
    const view = fitRect([100, 200, 300, 300], 432, 232, 16);
    expect(view.zoom).toBeCloseTo(2, 9);
    expect(imageToScreen(view, [200, 250])).toEqual([216, 116]);
    expect(screenToImage(view, imageToScreen(view, [123, 456]))[0]).toBeCloseTo(123, 9);
    const zoomed = zoomImageAt(view, [50, 60], 1.7);
    const before = screenToImage(view, [50, 60]);
    const after = screenToImage(zoomed, [50, 60]);
    expect(after[0]).toBeCloseTo(before[0], 9);
    expect(after[1]).toBeCloseTo(before[1], 9);
  });

  it('area, punto interno, autointersezione, vertice e lato più vicini', () => {
    const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect(Math.abs(polygonArea(square))).toBe(100);
    expect(pointInPolygon(5, 5, square)).toBe(true);
    expect(pointInPolygon(15, 5, square)).toBe(false);
    expect(polygonSelfIntersects(square)).toBe(false);
    expect(polygonSelfIntersects([[0, 0], [10, 10], [10, 0], [0, 10]])).toBe(true);
    expect(nearestVertex(square, [9, 9.5], 2)).toBe(2);
    expect(nearestVertex(square, [5, 5], 2)).toBe(-1);
    expect(nearestEdge(square, [5, 0.5], 1, true)).toBe(0);
    expect(nearestEdge(square, [0.5, 5], 1, true)).toBe(3);
    expect(nearestEdge(square, [0.5, 5], 1, false)).toBe(-1);
  });

  it('editor del contorno: aggiungi, chiudi, sposta (un passo), inserisci, togli, annulla', () => {
    const editor = new ContourEditor();
    expect(editor.problem()).toMatch(/almeno 3/);
    editor.add([0, 0]);
    editor.add([10, 0]);
    editor.add([10, 10]);
    expect(editor.problem()).toMatch(/Chiudi/);
    expect(editor.close()).toBe(true);
    expect(editor.add([5, 5])).toBe(false);
    expect(editor.problem()).toBeNull();
    editor.beginMove();
    editor.move(2, [12, 12]);
    editor.move(2, [14, 14]);
    editor.endMove();
    editor.undo();
    expect(editor.points[2]).toEqual([10, 10]);
    editor.insertAfter(0, [5, -1]);
    expect(editor.points).toHaveLength(4);
    editor.remove(1);
    editor.remove(1);
    expect(editor.closed).toBe(false);
    editor.undo();
    expect(editor.closed).toBe(true);
    editor.replace([[0, 0], [10, 10], [10, 0], [2, 8]]);
    expect(editor.problem()).toMatch(/incrocia/);
  });
});

/** Camera dall'alto: R = diag(1, −1, −1), t = (0, 0, 1000) → centro in (0, 0, 1000), guarda verso −Z. */
function topCamera(): PhotoCamera {
  return {
    model: 'pinhole-radiale',
    width: 2000,
    height: 2000,
    fx: 1000,
    fy: 1000,
    cx: 1000,
    cy: 1000,
    k1: 0,
    k2: 0,
    rotation: [
      [1, 0, 0],
      [0, -1, 0],
      [0, 0, -1],
    ],
    translation: [0, 0, 1000],
    centerMm: [0, 0, 1000],
  };
}

function topProjection(): HoldPhotoProjection {
  return {
    photoId: 'p1',
    width: 2000,
    height: 2000,
    camera: topCamera(),
    originMm: [0, 0],
    surface: [0, 0, 0, 0, 0, 0],
    projectionLocalMm: [],
    projectionViewGlb: [],
    approximationMaxErrorPx: 0,
    holdRectPx: [0, 0, 2000, 2000],
    insideImageFraction: 1,
    inFront: true,
    viewCos: 1,
    mmPerPx: 1,
    distanceMm: 1000,
  };
}

describe('proiezione sulla foto', () => {
  it('vertice di view.glb → pannello (origine e superficie) → pixel con distorsione', () => {
    const projection = { originMm: [100, 50], surface: [2, 0.01, 0, 0, 0, 0] };
    const P = viewToPanelMm(projection, 0.01, 0.02, 0.003);
    expect(P[0]).toBeCloseTo(110, 9);
    expect(P[1]).toBeCloseTo(70, 9);
    expect(P[2]).toBeCloseTo(3 + 2 + 0.01 * 110, 9);
    const camera = topCamera();
    const q = projectPanelPoint({ camera }, [100, 200, 0])!;
    expect(q.u).toBeCloseTo(1100, 9);
    expect(q.v).toBeCloseTo(800, 9);
    expect(q.depth).toBeCloseTo(1000, 9);
    const distorted = projectPanelPoint({ camera: { ...camera, k1: 0.5 } }, [100, 0, 0])!;
    // x' = 0,1; d = 1 + 0,5·0,01 → u = 1000·0,1·1,005 + 1000.
    expect(distorted.u).toBeCloseTo(1100.5, 9);
    expect(projectPanelPoint({ camera }, [0, 0, 2000])).toBeNull();
  });

  it('triangoli sotto il contorno: visibili, nascosti, visti di spalle', () => {
    const m = 0.001;
    // Quadrato in alto (z = 10 mm) di lato 20 mm centrato nell'origine, due triangoli antiorari (normale +Z);
    // lo stesso quadrato sotto (z = 0) nascosto; un triangolo a destra con normale −Z (di spalle).
    const positions = [
      -10, -10, 10, 10, -10, 10, 10, 10, 10, -10, 10, 10,
      -10, -10, 0, 10, -10, 0, 10, 10, 0, -10, 10, 0,
      30, -10, 10, 40, 10, 10, 50, -10, 10,
    ].map((value) => value * m);
    const index = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10];
    // Contorno sulla foto che copre tutto (pixel: u = 1000 + x, v = 1000 − y, distanza ~1000 mm).
    const contour = [[900, 900], [1100, 900], [1100, 1100], [900, 1100]];
    const result = trianglesUnderContour(positions, index, topProjection(), contour);
    expect(Array.from(result.selected)).toEqual([1, 1, 0, 0, 0]);
    expect(result.count).toBe(2);
    expect(result.hidden).toBe(2);
    // Contorno solo sulla metà sinistra: un triangolo (baricentro a sinistra).
    const left = trianglesUnderContour(positions, index, topProjection(), [[985, 985], [1000, 985], [1000, 1015], [985, 1015]]);
    expect(left.count).toBe(1);
  });
});

describe('riporti dalla foto', () => {
  const choice: TransferChoice = { kind: 'colore', zone: 'lucido', scope: 'selezione', color: null, shape: 'piana', edgeMarginMm: 1 };
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];

  it('corpo della richiesta con i controlli del server', () => {
    expect(buildTransferRequest(null, square, true, choice)).toEqual({ ok: false, error: 'Scegli una foto.' });
    expect(buildTransferRequest('p1', square, false, choice).ok).toBe(false);
    expect(buildTransferRequest('p1', [[0, 0], [10, 10], [10, 0], [0, 10]], true, choice).ok).toBe(false);
    const color = buildTransferRequest('p1', [[0.123, 0], [10, 0], [10, 10]], true, { ...choice, color: [255, 0, 10] });
    expect(color).toEqual({ ok: true, body: { photoId: 'p1', kind: 'colore', contourPx: [[0.12, 0], [10, 0], [10, 10]], scope: 'selezione', colorSrgb: [255, 0, 10] } });
    const shape = buildTransferRequest('p1', square, true, { ...choice, kind: 'forma', edgeMarginMm: 2.345 });
    expect(shape.ok && shape.body).toMatchObject({ kind: 'forma', shape: 'piana', edgeMarginMm: 2.35 });
    expect(buildTransferRequest('p1', square, true, { ...choice, kind: 'forma', edgeMarginMm: 11 }).ok).toBe(false);
    const zone = buildTransferRequest('p1', square, true, { ...choice, kind: 'zona', zone: 'grip' });
    expect(zone.ok && zone.body).toEqual({ photoId: 'p1', kind: 'zona', contourPx: square, zone: 'grip' });
  });

  it('tipi e ambiti disponibili con e senza prese lucide', () => {
    expect(transferKinds(false, false)[0]).toMatchObject({ kind: 'zona', available: false });
    expect(transferKinds(true, true)[0].reason).toMatch(/non salvate/);
    expect(transferKinds(true, false).every((item) => item.available)).toBe(true);
    expect(colorScopes(false).find((item) => item.value === 'zonaLucida')?.available).toBe(false);
  });

  it('stati e avvisi: i colori sulla selezione non riapplicati bloccano l\'export', () => {
    expect(transferStateLevel({ state: 'daRiapplicare', kind: 'colore', scope: 'selezione' })).toBe('error');
    expect(transferStateLevel({ state: 'daRiapplicare', kind: 'zona', scope: null })).toBe('todo');
    const alerts = transferAlerts({ toReapply: ['r1', 'r2'], staleColors: ['r2'], shapesPending: true });
    expect(alerts.map((item) => item.level)).toEqual(['error', 'warning', 'warning']);
    expect(alerts[0].text).toMatch(/esclusa dall'export/);
  });

  it('coppie dell\'allineamento a mano: ordine libero, contatore, corpo', () => {
    const pairs = new ManualPairs();
    pairs.addPhoto([1, 2]);
    pairs.addPhoto([3, 4]); // la coppia in corso ha già la foto: se ne apre un'altra
    pairs.addPanel([10, 20]);
    expect(pairs.pairs).toHaveLength(2);
    expect(pairs.pairs[1]).toEqual({ photoPx: [3, 4], panelMm: [10, 20] });
    pairs.addPanel([30, 40]);
    expect(pairs.complete).toBe(1);
    expect(pairs.counter(4, 6)).toMatch(/1 coppie \+ 1 incompleta.*mancano 3/);
    expect(pairs.body(4).ok).toBe(false);
    for (let k = 0; k < 4; k++) {
      pairs.addPhoto([k, k]);
      pairs.addPanel([k * 2, k * 2]);
    }
    const body = pairs.body(4);
    expect(body.ok && body.body.length).toBe(5);
    // La prima coppia (solo foto) resta incompleta e si toglie con ×.
    expect(pairs.pairs).toHaveLength(7);
    pairs.remove(0);
    expect(pairs.pairs).toHaveLength(6);
  });

  it('colori: esadecimale e mediana dentro una maschera', () => {
    expect(parseHexColor('#A05030')).toEqual([160, 80, 48]);
    expect(parseHexColor('rosso')).toBeNull();
    expect(hexColor([160.4, 80, 300])).toBe('#a050ff');
    const rgba = new Uint8ClampedArray([10, 10, 10, 255, 200, 100, 50, 255, 220, 120, 60, 255, 0, 0, 0, 0]);
    expect(medianColor(rgba, (p) => p > 0)).toEqual([220, 120, 60]);
    expect(medianColor(rgba, () => false)).toBeNull();
  });
});

describe('potenziometro', () => {
  it('angolo ↔ valore sulla corsa di 270°', () => {
    expect(knobAngle(0, 0, 100)).toBe(KNOB_START_DEG);
    expect(knobAngle(100, 0, 100)).toBe(KNOB_START_DEG + KNOB_SWEEP_DEG);
    expect(knobAngle(50, 0, 100)).toBe(0);
    for (const value of [0, 1, 25, 50, 99, 100]) expect(knobValueFromAngle(knobAngle(value, 0, 100), 0, 100)).toBe(value);
    expect(knobValueFromAngle(170, 0, 100)).toBe(100);
    expect(knobValueFromAngle(-170, 0, 100)).toBe(0);
    expect(pointerAngle(0, -1)).toBeCloseTo(0, 9);
    expect(pointerAngle(1, 0)).toBeCloseTo(90, 9);
  });

  it('trascinamento, rotella, tastiera', () => {
    expect(knobValueFromDrag(50, 25, 0, 0, 100)).toBe(60);
    expect(knobValueFromDrag(50, 0, 25, 0, 100)).toBe(40);
    expect(knobValueFromDrag(50, 40, 0, 0, 100, true)).toBe(54);
    expect(knobValueFromDrag(95, 100, 0, 0, 100)).toBe(100);
    expect(knobValueFromWheel(10, -100, 0, 100)).toBe(11);
    expect(knobValueFromWheel(10, 100, 0, 100, true)).toBe(5);
    expect(knobValueFromKey(10, 'PageUp', 0, 100)).toBe(20);
    expect(knobValueFromKey(10, 'End', 0, 100)).toBe(100);
    expect(knobValueFromKey(10, 'a', 0, 100)).toBeNull();
  });

  it('testi: livello e scala in mm', () => {
    expect(smoothingKnobText(0).sub).toBe('spenta');
    expect(smoothingKnobText(50).sub).toBe('difetti fino a ~8,0 mm');
    expect(smoothingKnobText(100).sub).toBe('difetti fino a ~40 mm');
  });
});

describe('modale', () => {
  it('testo delle messe a punto in attesa, conferma di chiusura, giro del fuoco', () => {
    expect(pendingRebuildText(0)).toMatch(/Nessuna/);
    expect(pendingRebuildText(1)).toBe('1 modifica in attesa di «Rigenera la presa».');
    expect(pendingRebuildText(2)).toBe('2 modifiche in attesa di «Rigenera la presa».');
    expect(mayClose(null, () => false)).toBe(true);
    let asked = '';
    expect(
      mayClose('Tratti non salvati.', (text) => {
        asked = text;
        return false;
      }),
    ).toBe(false);
    expect(asked).toMatch(/Chiudere senza salvare/);
    expect(nextFocusIndex(2, 3, false)).toBe(0);
    expect(nextFocusIndex(0, 3, true)).toBe(2);
    expect(nextFocusIndex(-1, 3, true)).toBe(2);
    expect(nextFocusIndex(0, 0, false)).toBe(-1);
  });

  it('coda dell\'anteprima: vince l\'ultima richiesta', () => {
    const queue = new LatestRequestQueue<number>();
    expect(queue.submit(1)).toEqual({ start: true, dropped: null });
    expect(queue.submit(2)).toEqual({ start: false, dropped: null });
    expect(queue.submit(3)).toEqual({ start: false, dropped: 2 });
    expect(queue.finish()).toBe(3);
    expect(queue.busy).toBe(true);
    expect(queue.finish()).toBeNull();
    expect(queue.busy).toBe(false);
  });
});

function overview(): SmoothingOverview {
  return {
    order: [],
    reconstruction: { iterations: 2, appliedIterations: 2, maxIterations: 50, applies: 'rigenera', pending: false },
    localSmooth: { corrections: [{ mode: 'smooth', center: [1, 2, 3], radiusMm: 4 }], applied: [], minRadiusMm: 1, maxRadiusMm: 30, maxCorrections: 20, fillCorrections: 1, applies: 'rigenera', pending: false },
    hold: { level: 0, scaleMm: 1, edgeSensitivity: 50, edgeAngleDeg: 43, strokes: [{ id: 'm1', kind: 'proteggi', radiusMm: 3, points: [[0, 0, 0]] }], key: '', fixedBelowZMm: 0.5, applies: 'subito', notice: '' },
    glossy: { available: false, reason: 'no', iterations: 0, strength: 'normale', maxIterations: 30, applies: 'subito' },
  };
}

describe('bozza del modale "Leviga"', () => {
  it('nessuna modifica → PATCH vuoto; le parti cambiate e quando valgono', () => {
    const saved = overview();
    const draft = draftFrom(saved);
    expect(draftPatch(saved, draft)).toEqual({});
    expect(draftChanges(saved, draft)).toEqual([]);
    draft.level = 60;
    draft.strokes = [{ kind: 'leviga', radiusMm: 5, points: [[1, 1, 1]] }];
    draft.reconIterations = 4;
    draft.localSmooth = [];
    draft.glossyIterations = 5; // zona lucida non disponibile: ignorata
    expect(draftPatch(saved, draft)).toEqual({
      hold: { level: 60, strokes: { remove: ['m1'], add: [{ kind: 'leviga', radiusMm: 5, points: [[1, 1, 1]] }] } },
      reconstruction: { iterations: 4 },
      localSmooth: [],
    });
    const changes = draftChanges(saved, draft);
    expect(changes.filter((item) => item.applies === 'subito')).toHaveLength(3);
    expect(changes.filter((item) => item.applies === 'rigenera')).toHaveLength(2);
    expect(strokeChanges(saved.hold.strokes, saved.hold.strokes)).toEqual({ remove: [], add: [] });
  });
});

describe('bozza della gomma', () => {
  const saved = [
    { id: 'g1', radiusMm: 2, points: [[0, 0, 0]] },
    { id: 'g2', radiusMm: 1, points: [[1, 1, 1]] },
  ];

  it('stati, anteprima solo dei tratti non applicati, annulla, PATCH', () => {
    const draft = new EraserDraft(saved, [saved[0]]);
    expect(draft.items().map((item) => item.state)).toEqual(['applicato', 'salvato']);
    expect(draft.previewStrokes().map((item) => item.id)).toEqual(['g2']);
    expect(draft.dirty).toBe(false);
    expect(draft.add({ radiusMm: 0.5, points: [[2, 2, 2]] })).toBeNull();
    draft.remove(0);
    expect(draft.removedApplied()).toEqual(['g1']);
    expect(draft.patch()).toEqual({ remove: ['g1'], add: [{ radiusMm: 0.5, points: [[2, 2, 2]] }] });
    expect(draft.changeText()).toBe('1 tratto nuovo, tolti g1');
    expect(draft.undo()).toBe(true);
    expect(draft.removedApplied()).toEqual([]);
    expect(draft.undo()).toBe(true);
    expect(draft.dirty).toBe(false);
    expect(draft.undo()).toBe(false);
    draft.add({ radiusMm: 1, points: [[3, 3, 3]] });
    draft.clearNew();
    expect(draft.dirty).toBe(false);
  });

  it('scala logaritmica del raggio', () => {
    expect(eraserRadiusFromSlider(0)).toBe(0.3);
    expect(eraserRadiusFromSlider(1000)).toBe(30);
    expect(eraserRadiusFromSlider(500)).toBe(3);
    for (const r of [0.3, 1, 2, 7.5, 30]) expect(eraserRadiusFromSlider(eraserSliderFromRadius(r))).toBeCloseTo(r, 1);
  });
});

describe('aspetto finale', () => {
  it('raggruppa i triangoli per materiale nell\'ordine indicato', () => {
    const index = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const { index: grouped, counts } = groupByMaterial(index, [2, 0, 9], [0, 2]);
    expect(counts).toEqual([2, 1]);
    expect(Array.from(grouped)).toEqual([3, 4, 5, 6, 7, 8, 0, 1, 2]);
  });

  it('unisce zone e colori dalla foto; senza colori restano le zone', () => {
    const zones = { labels: [0, 1], materials: [], smoothing: 3, strength: 'forte' as const };
    expect(mergeAppearance(zones, null)).toBe(zones);
    const merged = mergeAppearance(null, {
      reconFingerprint: 'x',
      triangleCount: 2,
      zonesUsed: false,
      materials: [{ id: 0, name: 'grip', baseColorLinear: [0.1, 0.2, 0.3], baseColorSrgb: [1, 2, 3], roughness: 0.9 }],
      triangleMaterial: null,
      appearanceKey: 'k',
      staleColorTransfers: [],
      ignoredColorTransfers: [],
    })!;
    expect(merged.labels).toEqual([0, 0]);
    expect(merged.triangleMaterial).toEqual([0, 0]);
    expect(merged.finalMaterials?.[0]).toMatchObject({ id: 0, roughness: 0.9 });
  });
});
