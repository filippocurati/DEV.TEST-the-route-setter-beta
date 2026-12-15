import { describe, expect, it } from 'vitest';
import type { HoldSummary } from '../src/api/types';
import {
  GLOSSY_FILL_DEFAULTS,
  PANELS,
  afterRebuildTodo,
  defaultOpenPanels,
  describeGlossyFill,
  describeShapeProgress,
  exportStatus,
  glossyFillModeOptions,
  glossyFillPatch,
  glossyFillValues,
  rebuildConfirmation,
  shapeState,
  zoneProposals,
} from '../src/holds/refine';
import { qualityIndicators } from '../src/holds/review';

function hold(overrides: Partial<HoldSummary> = {}): HoldSummary {
  return {
    id: 7,
    name: 'Lingotto',
    extracted: true,
    upToDate: true,
    status: 'valid',
    statusSetByUser: false,
    autoStatus: 'valid',
    statusReasons: [],
    hasReconstruction: true,
    reconstructedAreaRatio: 0.02,
    failedChecks: [],
    warnings: [],
    noDataFraction: 0,
    touchesBorder: false,
    settings: { cutHeightMm: 1.5, smoothingIterations: 0, targetTriangles: 20000, corrections: [] },
    reconstructedWith: { cutHeightMm: 1.5, smoothingIterations: 0, targetTriangles: 20000, corrections: [], glossyFillEnabled: true },
    pendingChanges: false,
    pendingChangeList: [],
    hasPreview: true,
    version: '1',
    exportable: true,
    ...overrides,
  };
}

const form = (overrides: Partial<{ mode: string; islands: string; surface: string; coverageThreshold: string; coverageWindowMm: string }> = {}) => ({
  mode: 'auto',
  islands: 'coherent',
  surface: 'membrane',
  coverageThreshold: '0,50',
  coverageWindowMm: '5,0',
  ...overrides,
});

describe('pannelli del dettaglio', () => {
  it('quattro pannelli in ordine di flusso, con forma da rigenerare e finitura immediata', () => {
    expect(PANELS.map((item) => item.id)).toEqual(['hold', 'shape', 'finish', 'output']);
    expect(PANELS.find((item) => item.id === 'shape')!.effect).toBe('rebuild');
    expect(PANELS.find((item) => item.id === 'finish')!.effect).toBe('immediate');
    expect(PANELS.find((item) => item.id === 'shape')!.badge).toContain('Rigenera la presa');
  });

  it('apre la forma se ci sono messe a punto e la finitura se le zone sono da rifare', () => {
    expect([...defaultOpenPanels(hold(), true)]).toEqual(['hold']);
    expect(defaultOpenPanels(hold({ pendingChanges: true }), true).has('shape')).toBe(true);
    expect(defaultOpenPanels(hold({ hasReconstruction: false }), true).has('shape')).toBe(true);
    const stale = hold({ zones: { state: 'stale', used: false, glossyFraction: 0.3, source: 'manuale', updatedAt: 'x' } });
    expect(defaultOpenPanels(stale, true).has('finish')).toBe(true);
    expect(defaultOpenPanels(stale, false).has('finish')).toBe(false);
  });
});

describe('stato della forma', () => {
  it('elenca le messe a punto da applicare e permette di annullarle', () => {
    const state = shapeState(hold({ pendingChanges: true, pendingChangeList: ['altezza del taglio: 1,5 → 2,0 mm', 'isole della zona lucida: tenute se coerenti → scartate'] }), false);
    expect(state.kind).toBe('pending');
    expect(state.title).toBe('Messe a punto da applicare (2)');
    expect(state.changes).toHaveLength(2);
    expect(state.emphasize && state.canRebuild && state.canRevert).toBe(true);
  });

  it('forma aggiornata, lavoro in corso, regione cambiata, scartata e mai ricostruita', () => {
    const current = shapeState(hold(), false);
    expect(current.kind).toBe('current');
    expect(current.emphasize || current.canRevert).toBe(false);
    expect(current.canRebuild).toBe(true);
    expect(shapeState(hold({ pendingChanges: true }), true)).toMatchObject({ kind: 'running', canRebuild: false, canRevert: false });
    expect(shapeState(hold({ upToDate: false }), false)).toMatchObject({ kind: 'extract', canRebuild: false });
    expect(shapeState(hold({ status: 'discarded' }), false)).toMatchObject({ kind: 'discarded', canRebuild: false });
    expect(shapeState(hold({ hasReconstruction: false, lastReconstruction: null }), false)).toMatchObject({ kind: 'never', canRebuild: true, emphasize: true });
    expect(shapeState(hold({ hasReconstruction: false, lastReconstruction: { message: 'errore' } }), false)).toMatchObject({ kind: 'failed', changes: ['errore'] });
  });

  it('avvisa prima di rigenerare se le zone salvate valgono e dice cosa rifare dopo', () => {
    expect(rebuildConfirmation(hold(), 'none', true)).toBeNull();
    expect(rebuildConfirmation(hold(), 'stale', true)).toBeNull();
    const text = rebuildConfirmation(hold(), 'valid', true)!;
    expect(text).toContain('non varranno più');
    expect(text).toContain('esclusa dall\'export');
    expect(text).toContain('«Lingotto»');
    // Senza lo stato letto dal server vale quello del riepilogo.
    expect(rebuildConfirmation(hold({ zones: { state: 'valid', used: true, glossyFraction: 0.3, source: 'manuale', updatedAt: 'x' } }), null, false)).toContain('Prese lucide');

    const rebuilt = hold({ zones: { state: 'stale', used: false, glossyFraction: 0.3, source: 'manuale', updatedAt: 'x' } });
    expect(afterRebuildTodo(rebuilt, true, true)[0]).toContain('Finitura');
    expect(afterRebuildTodo(hold(), false, true)).toEqual([]);
    expect(afterRebuildTodo(hold({ status: 'toReview' }), false, true)).toEqual(['Controlla i motivi di "da rivedere" nel pannello "Presa".']);
    expect(afterRebuildTodo(hold({ glossyFill: { enabled: true, applied: true } }), false, true)[0]).toContain('Lucido dalla zona riempita');
  });

  it('descrive l\'avanzamento del lavoro', () => {
    expect(describeShapeProgress({ fraction: 0.456, message: 'Presa 7: Poisson', stage: 'ricostruzione' })).toBe('46% · Presa 7: Poisson');
    expect(describeShapeProgress(null)).toBe('');
  });
});

describe('zona lucida come superficie tesa', () => {
  it('valori con i predefiniti del server e voci del modo con il valore della sessione', () => {
    expect(glossyFillValues(hold().settings)).toEqual(GLOSSY_FILL_DEFAULTS);
    expect(glossyFillValues({ ...hold().settings!, glossyFill: { mode: 'on', islands: 'keep', coverageThreshold: 0.4, coverageWindowMm: 7, surface: 'biharmonic' } }).surface).toBe('biharmonic');
    expect(glossyFillModeOptions(true)[0].label).toContain('acceso');
    expect(glossyFillModeOptions(false)[0].label).toContain('spento');
  });

  it('PATCH solo dei valori cambiati, con gli stessi limiti del server', () => {
    const settings = hold().settings;
    expect(glossyFillPatch(form(), settings)).toEqual({ ok: true, body: {} });
    expect(glossyFillPatch(form({ mode: 'off', coverageThreshold: '0,4' }), settings)).toEqual({ ok: true, body: { glossyFill: { mode: 'off', coverageThreshold: 0.4 } } });
    expect(glossyFillPatch(form({ islands: 'discard', coverageWindowMm: '7' }), settings)).toEqual({ ok: true, body: { glossyFill: { islands: 'discard', coverageWindowMm: 7 } } });
    expect(glossyFillPatch(form({ mode: 'sempre' }), settings).ok).toBe(false);
    expect(glossyFillPatch(form({ islands: 'tutte' }), settings).ok).toBe(false);
    expect(glossyFillPatch(form({ surface: 'sferica' }), settings).ok).toBe(false);
    expect(glossyFillPatch(form({ surface: 'biharmonic' }), settings)).toEqual({ ok: true, body: { glossyFill: { surface: 'biharmonic' } } });
    expect(glossyFillPatch(form({ coverageThreshold: '0,95' }), settings).ok).toBe(false);
    expect(glossyFillPatch(form({ coverageThreshold: 'x' }), settings).ok).toBe(false);
    expect(glossyFillPatch(form({ coverageWindowMm: '2' }), settings).ok).toBe(false);
    expect(glossyFillPatch(form({ coverageWindowMm: '' }), settings).ok).toBe(false);
  });

  it('descrive la prossima e l\'ultima ricostruzione', () => {
    expect(describeGlossyFill(hold({ glossyFillActive: true, glossyFill: { enabled: true, applied: true, areaMm2: 1234, filledSurfaceAreaRatio: 0.21 } }))).toBe(
      'Zona lucida come superficie tesa: accesa nella prossima ricostruzione; ultima ricostruzione: zona di 1234 mm² resa superficie tesa (21,0% della superficie).',
    );
    expect(describeGlossyFill(hold({ glossyFillActive: false }))).toContain('spenta nella prossima ricostruzione; ultima ricostruzione senza il passo');
    expect(describeGlossyFill(hold({ glossyFill: { enabled: true, applied: false } }))).toContain('nessuna zona poco coperta');
  });

  it('indicatori: la soglia vale per la superficie inventata fuori dalla zona riempita', () => {
    const filled = hold({
      reconstructedAreaRatio: 0.32,
      glossyFill: { enabled: true, applied: true, filledSurfaceAreaRatio: 0.21, reconstructedAreaRatioOutsideFill: 0.06 },
      autoMerge: { parts: 3, holeAreaMm2: 15877, regionBoundaryFraction: 0.789 },
    });
    expect(qualityIndicators(filled)).toEqual([
      { level: 'info', text: 'Ricostruita fuori dalla zona lucida 6,0%' },
      { level: 'info', text: 'Zona lucida tesa 21,0%' },
      { level: 'warning', text: 'Unita automaticamente (3 parti): da verificare' },
    ]);
    expect(qualityIndicators(hold({ reconstructedAreaRatio: 0.32 }))[0]).toEqual({ level: 'warning', text: 'Ricostruita 32,0%' });
  });
});

describe('finitura ed export', () => {
  it('con la zona riempita la proposta primaria è "Lucido dalla zona riempita", le altre restano alternative', () => {
    const withFilled = zoneProposals(true);
    expect(withFilled.map((item) => item.action)).toEqual(['from-filled', 'propose', 'from-reconstructed']);
    expect(withFilled.filter((item) => item.primary).map((item) => item.label)).toEqual(['Lucido dalla zona riempita']);
    const without = zoneProposals(false);
    expect(without.map((item) => item.action)).toEqual(['propose', 'from-reconstructed']);
    expect(without[0].primary).toBe(true);
  });

  it('dice se la presa va all\'export e perché no', () => {
    expect(exportStatus(hold(), false)).toEqual({ included: true, text: 'Inclusa nel prossimo export, a finitura unica.' });
    expect(exportStatus(hold({ zones: { state: 'valid', used: true, glossyFraction: 0.3, source: 'manuale', updatedAt: 'x' } }), true).text).toContain('con le zone');
    expect(exportStatus(hold({ exportable: false, status: 'toReview' }), true).text).toContain('"valida"');
    expect(exportStatus(hold({ exportable: false, zones: { state: 'stale', used: false, glossyFraction: 0.3, source: 'manuale', updatedAt: 'x' } }), true).text).toContain('Finitura');
    expect(exportStatus(hold({ exportable: false, status: 'discarded' }), true).text).toContain('scartata');
    expect(exportStatus(hold({ exportable: false, upToDate: false }), true).text).toContain('Conferma e dividi');
  });
});
