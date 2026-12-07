import { describe, expect, it } from 'vitest';
import type { JobInfo, PanelDocument, RegionsDocument } from '../src/api/types';
import { buildNotices, describeJob, describeStage } from '../src/format';
import { finishedBetween } from '../src/jobBar';
import { parseRoute, routeHash } from '../src/router';

function job(id: string, state: JobInfo['state'], fraction = 0.5): JobInfo {
  return { id, kind: 'analysis', sessionId: 's', description: 'Analisi di «x»', state, fraction, stage: 'raster', message: 'Raster 50%', cancelRequested: false, startedAt: '' };
}

describe('navigazione', () => {
  it('interpreta e ricostruisce i frammenti', () => {
    expect(parseRoute('')).toEqual({ screen: 'sessions' });
    expect(parseRoute('#/nuova')).toEqual({ screen: 'new' });
    const route = parseRoute('#/sessione/20261207-120000-pannello%20rosso');
    expect(route).toEqual({ screen: 'identify', sessionId: '20261207-120000-pannello rosso' });
    expect(parseRoute(routeHash(route))).toEqual(route);
    expect(parseRoute('#/qualcosa')).toEqual({ screen: 'sessions' });
  });
});

describe('barra del lavoro', () => {
  it('riconosce la fine di un lavoro, anche se nuovo e già terminato tra due interrogazioni', () => {
    expect(finishedBetween(job('a', 'running'), job('a', 'completed'))).toBe(true);
    expect(finishedBetween(job('a', 'completed'), job('a', 'completed'))).toBe(false);
    expect(finishedBetween(job('a', 'completed'), job('b', 'failed'))).toBe(true);
    expect(finishedBetween(null, job('a', 'completed'))).toBe(false);
    expect(finishedBetween(job('a', 'running'), job('a', 'running'))).toBe(false);
  });

  it('descrive avanzamento ed esito', () => {
    expect(describeJob(job('a', 'running'))).toBe('Analisi di «x»: Raster 50% (50%)');
    expect(describeJob(job('a', 'canceled'))).toContain('annullato');
    expect(describeJob({ ...job('a', 'failed'), error: 'file mancante' })).toContain('file mancante');
    expect(describeStage('interrupted')).toBe('interrotta');
    expect(describeStage(undefined)).toBe('non eseguita');
  });
});

describe('avvisi dell\'Identificazione', () => {
  const panel: PanelDocument = {
    longMm: 1200,
    shortMm: 565.4,
    declaredLongMm: 1200,
    declaredShortMm: 560,
    mmPerUnit: 36.1,
    scaleSource: 'latoLungoDichiarato',
    alternativeMmPerUnit: 35.75,
    alternativeScaleSource: 'latoCortoDichiarato',
    alternativeScaleDifferencePercent: -0.96,
    measuredAspect: 2.122,
    declaredAspect: 2.143,
    rotationDeg: 3,
    cellMm: 0.5,
    rasterWidth: 2400,
    rasterHeight: 1131,
    surfaceRmsMm: 0.4,
    warnings: ['Ci sono dati di prese oltre il bordo destro del rettangolo…'],
  };
  const regions: RegionsDocument = {
    nextId: 33,
    revision: 1,
    lastOperation: 'identificazione automatica',
    parameters: { minHeightMm: 4, openingMm: 1, minAreaMm2: 300 },
    expectedHolds: 31,
    expectedComparison: 'Trovate 30 regioni, attese 31 prese.',
    regions: [
      { id: 1, fingerprint: '', cells: 10, areaMm2: 400, boundsCells: [], boundsMm: [0, 0, 10, 10], maxHeightMm: 20, meanColorSrgb: [1, 2, 3], noDataFraction: 0, touchesBorder: true, labelCellIj: [0, 0] },
    ],
  };

  it('mostra la scala usata con l\'alternativa, l\'avviso sul bordo, il confronto con le prese attese', () => {
    const notices = buildNotices(panel, regions, ['Il file sorgente è cambiato.']);
    const texts = notices.map((notice) => notice.text);
    expect(texts[0]).toBe('Il file sorgente è cambiato.');
    expect(texts.some((text) => text.includes('Scala dal lato lungo dichiarato') && text.includes('dal lato corto dichiarato') && text.includes('(-1,0%)') && text.includes('36,1000'))).toBe(true);
    expect(notices.find((notice) => notice.text.includes('oltre il bordo'))?.level).toBe('warning');
    expect(notices.find((notice) => notice.text.includes('attese 31'))?.level).toBe('warning');
    expect(texts.some((text) => text.includes('toccano il bordo') && text.includes('1'))).toBe(true);
  });

  it('il confronto è un\'informazione quando il numero coincide', () => {
    const matching = { ...regions, expectedHolds: 1, expectedComparison: 'Trovate 1 regioni, come atteso.' };
    expect(buildNotices(panel, matching, []).find((notice) => notice.text.includes('come atteso'))?.level).toBe('info');
  });
});
