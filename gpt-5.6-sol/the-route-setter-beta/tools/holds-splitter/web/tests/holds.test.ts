import { BoxGeometry, BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { HoldSummary, JobInfo } from '../src/api/types';
import {
  addCorrection,
  countByFilter,
  describeCorrection,
  describeStatus,
  filterHolds,
  missingPreviews,
  parseDecimal,
  qualityIndicators,
  removeCorrection,
  settingsPatch,
} from '../src/holds/review';
import { clickToNdc, fitCamera, holdMmToView, pickHoldPoint, viewToHoldMm } from '../src/holds/viewFrame';
import { parseRoute, routeHash } from '../src/router';
import { exportResultOf } from '../src/screens/exportScreen';

/** Stessi valori di <c>HoldReviewTests.FrameReference</c> (C#): millimetri della presa e metri della vista. */
const FRAME_REFERENCE: [number[], number[]][] = [
  [[12.5, -40, 7.25], [0.0125, -0.04, 0.00725]],
  [[-3, 25, 0], [-0.003, 0.025, 0]],
];

function hold(overrides: Partial<HoldSummary> = {}): HoldSummary {
  return {
    id: 1,
    name: 'Presa 1',
    extracted: true,
    upToDate: true,
    status: 'valid',
    statusSetByUser: false,
    autoStatus: 'valid',
    statusReasons: [],
    hasReconstruction: true,
    sizeMm: [60, 50, 20],
    triangles: 20000,
    volumeMm3: 30000,
    reconstructedAreaRatio: 0.02,
    failedChecks: [],
    openBoundaries: null,
    warnings: [],
    noDataFraction: 0,
    touchesBorder: false,
    scanColorSrgb: [200, 40, 40],
    finalColorSrgb: [200, 40, 40],
    finalColorLinear: [0.58, 0.02, 0.02],
    settings: { cutHeightMm: 1.5, smoothingIterations: 0, targetTriangles: 20000, corrections: [] },
    pendingChanges: false,
    hasPreview: false,
    version: '1',
    exportable: true,
    ...overrides,
  };
}

describe('riferimento del visualizzatore', () => {
  it('passa dai metri della vista ai millimetri della presa senza scambi di assi', () => {
    for (const [mm, view] of FRAME_REFERENCE) {
      expect(viewToHoldMm({ x: view[0], y: view[1], z: view[2] })).toEqual(mm.map((value) => value + 0));
      const back = holdMmToView(mm);
      expect(back.x).toBeCloseTo(view[0], 12);
      expect(back.y).toBeCloseTo(view[1], 12);
      expect(back.z).toBeCloseTo(view[2], 12);
    }
  });

  it('il clic sul modello restituisce il punto colpito nei millimetri della presa', () => {
    // Una L in metri come nel view.glb: braccio lungo lungo X, braccio corto verso +Y, alta 20 mm.
    const model = new Group();
    const material = new MeshBasicMaterial();
    const long = new Mesh(new BoxGeometry(0.06, 0.02, 0.02), material);
    long.geometry.translate(0, -0.015, 0.01);
    const short = new Mesh(new BoxGeometry(0.02, 0.03, 0.02), material);
    short.geometry.translate(-0.02, 0.01, 0.01);
    model.add(long, short);

    const camera = new PerspectiveCamera(30, 16 / 9, 0.001, 10);
    camera.position.set(0, 0, 0.5);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();

    // Punto sulla sommità della punta del braccio lungo (+X), proiettato sullo schermo come farebbe un clic.
    const target = new Vector3(0.025, -0.015, 0.02);
    const ndc = target.clone().project(camera);
    const picked = pickHoldPoint({ x: ndc.x, y: ndc.y }, camera, model);
    expect(picked).not.toBeNull();
    expect(picked![0]).toBeCloseTo(25, 1);
    expect(picked![1]).toBeCloseTo(-15, 1);
    expect(picked![2]).toBeCloseTo(20, 1);

    // Il braccio corto è a −X, +Y: un clic lì non diventa un punto specchiato.
    const shortTop = new Vector3(-0.02, 0.02, 0.02).project(camera);
    const pickedShort = pickHoldPoint({ x: shortTop.x, y: shortTop.y }, camera, model)!;
    expect(pickedShort[0]).toBeCloseTo(-20, 1);
    expect(pickedShort[1]).toBeCloseTo(20, 1);

    // Fuori dal modello: nessun punto.
    expect(pickHoldPoint({ x: 0.95, y: 0.95 }, camera, model)).toBeNull();
  });

  it('il modello caricato da un BufferGeometry in metri dà gli stessi millimetri', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.01, -0.01, 0.005, 0.01, -0.01, 0.005, 0, 0.01, 0.005]), 3));
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    const camera = new PerspectiveCamera(30, 1, 0.001, 10);
    camera.position.set(0, 0, 0.2);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    expect(pickHoldPoint({ x: 0, y: 0 }, camera, mesh)).toEqual([0, 0, 5]);
  });

  it('converte le coordinate del clic e inquadra la presa', () => {
    expect(clickToNdc(150, 50, { left: 100, top: 0, width: 100, height: 100 })).toEqual({ x: 0, y: 0 });
    expect(clickToNdc(100, 0, { left: 100, top: 0, width: 100, height: 100 })).toEqual({ x: -1, y: 1 });
    const fit = fitCamera({ x: -0.03, y: -0.02, z: 0 }, { x: 0.03, y: 0.02, z: 0.02 }, 30, 16 / 9);
    expect(fit.target).toEqual({ x: 0, y: 0, z: 0.01 });
    expect(fit.position.z).toBeGreaterThan(0.05);
    expect(fit.up).toEqual({ x: 0, y: 1, z: 0 });
    expect(fit.near).toBeGreaterThan(0);
    expect(fit.far).toBeGreaterThan(fit.near);
  });
});

describe('revisione delle prese', () => {
  it('filtra e conta per stato', () => {
    const holds = [
      hold({ id: 1 }),
      hold({ id: 2, status: 'toReview' }),
      hold({ id: 3, status: 'discarded', exportable: false }),
      hold({ id: 4, upToDate: false, exportable: false }),
      hold({ id: 5, extracted: false, hasReconstruction: false, status: null, exportable: false }),
    ];
    expect(filterHolds(holds, 'valid').map((item) => item.id)).toEqual([1]);
    expect(filterHolds(holds, 'pending').map((item) => item.id)).toEqual([4, 5]);
    expect(countByFilter(holds)).toEqual({ all: 5, valid: 1, toReview: 1, discarded: 1, pending: 2 });
    expect(describeStatus(holds[4])).toBe('da estrarre');
    expect(describeStatus(holds[1])).toBe('da rivedere');
  });

  it('mostra gli indicatori di qualità con la virgola decimale', () => {
    const indicators = qualityIndicators(
      hold({ reconstructedAreaRatio: 0.25, failedChecks: ['closedAndConsistent'], noDataFraction: 0.125, touchesBorder: true, pendingChanges: true }),
    );
    expect(indicators.map((item) => item.text)).toEqual([
      'Ricostruita 25,0%',
      'Controlli non superati: closedAndConsistent',
      'Senza dati 12,5%',
      'Tocca il bordo del pannello',
      'Messe a punto da applicare: rigenera la presa',
    ]);
    expect(indicators.every((item) => item.level === 'warning')).toBe(true);
    expect(qualityIndicators(hold())).toEqual([{ level: 'info', text: 'Ricostruita 2,0%' }]);
    // Mai estratta: lo dice già lo stato, non è una "regione cambiata".
    expect(qualityIndicators(hold({ extracted: false, upToDate: false, hasReconstruction: false, reconstructedAreaRatio: null }))).toEqual([]);
    expect(qualityIndicators(hold({ upToDate: false })).map((item) => item.text)).toContain('Regione cambiata: da estrarre di nuovo');
  });

  it('costruisce il PATCH dei parametri solo con i valori cambiati e con gli stessi limiti del server', () => {
    const current = hold().settings!;
    expect(settingsPatch({ cutHeightMm: '2,5', smoothingIterations: '0', targetTriangles: '20000' }, current)).toEqual({ ok: true, body: { cutHeightMm: 2.5 } });
    expect(settingsPatch({ cutHeightMm: '1,5', smoothingIterations: '4', targetTriangles: '18.000' }, current)).toEqual({
      ok: true,
      body: { smoothingIterations: 4, targetTriangles: 18000 },
    });
    expect(settingsPatch({ cutHeightMm: '0,1', smoothingIterations: '0', targetTriangles: '20000' }, current).ok).toBe(false);
    expect(settingsPatch({ cutHeightMm: '1,5', smoothingIterations: '2,5', targetTriangles: '20000' }, current).ok).toBe(false);
    expect(settingsPatch({ cutHeightMm: '1,5', smoothingIterations: '0', targetTriangles: '40000' }, current).ok).toBe(false);
    expect(parseDecimal(' 3,25 ')).toBe(3.25);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNaN();
  });

  it('aggiunge e toglie correzioni locali nel punto cliccato', () => {
    const first = addCorrection([], 'fill', [1.234, -5.678, 9.999], '4,5');
    expect(first).toEqual({ ok: true, body: [{ mode: 'fill', center: [1.23, -5.68, 10], radiusMm: 4.5 }] });
    if (!first.ok) throw new Error();
    const second = addCorrection(first.body, 'smooth', [0, 0, 0], '3');
    expect(second.ok && second.body.length).toBe(2);
    expect(addCorrection([], 'fill', null, '3').ok).toBe(false);
    expect(addCorrection([], 'fill', [0, 0, 0], '100').ok).toBe(false);
    expect(removeCorrection(second.ok ? second.body : [], 0).map((item) => item.mode)).toEqual(['smooth']);
    expect(describeCorrection(first.body[0])).toBe('Riempi in (1,2; -5,7; 10,0) mm, raggio 4,5 mm');
  });

  it('trova le prese esportabili senza anteprima', () => {
    const holds = [hold({ id: 1 }), hold({ id: 2, hasPreview: true }), hold({ id: 3, exportable: false })];
    expect(missingPreviews(holds).map((item) => item.id)).toEqual([1]);
  });
});

describe('navigazione ed export', () => {
  it('interpreta le rotte delle prese e dell\'export', () => {
    expect(parseRoute('#/sessione/abc/prese')).toEqual({ screen: 'holds', sessionId: 'abc', holdId: null });
    expect(parseRoute('#/sessione/abc/prese/12')).toEqual({ screen: 'holds', sessionId: 'abc', holdId: 12 });
    expect(parseRoute('#/sessione/abc/esporta')).toEqual({ screen: 'export', sessionId: 'abc' });
    expect(parseRoute('#/sessione/abc/esporta/3')).toEqual({ screen: 'sessions' });
    for (const route of [
      { screen: 'holds' as const, sessionId: 'a b', holdId: 7 },
      { screen: 'holds' as const, sessionId: 'x', holdId: null },
      { screen: 'export' as const, sessionId: 'x' },
    ]) {
      expect(parseRoute(routeHash(route))).toEqual(route);
    }
  });

  it('legge l\'esito dell\'export dal lavoro terminato', () => {
    const job: JobInfo = {
      id: 'j',
      kind: 'export',
      sessionId: 's',
      description: 'Export',
      state: 'completed',
      fraction: 1,
      stage: 'export',
      message: '',
      cancelRequested: false,
      startedAt: '',
      result: { targetDirectory: 'C:\\holds', exported: [], skipped: [], message: 'Riavvia il backend' },
    };
    expect(exportResultOf(job)?.message).toBe('Riavvia il backend');
    expect(exportResultOf({ ...job, state: 'failed' })).toBeNull();
    expect(exportResultOf({ ...job, kind: 'analysis' })).toBeNull();
  });
});
