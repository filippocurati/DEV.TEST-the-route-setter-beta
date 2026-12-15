import { describe, expect, it } from 'vitest';
import type { RegionInfo, RegionsDocument } from '../src/api/types';
import { autoMergeNotices, describeAutoMerge, operationMessage } from '../src/identify/autoMerge';

function region(id: number, autoMerge?: RegionInfo['autoMerge']): RegionInfo {
  return {
    id,
    fingerprint: 'x',
    cells: 100,
    areaMm2: 25,
    boundsCells: [0, 0, 9, 9],
    boundsMm: [0, 0, 5, 5],
    maxHeightMm: 20,
    meanColorSrgb: [100, 150, 200],
    noDataFraction: 0,
    touchesBorder: false,
    labelCellIj: [5, 5],
    autoMerge,
  };
}

function document(regions: RegionInfo[], mergeGlossyHoles?: boolean): RegionsDocument {
  return { nextId: 100, revision: 1, lastOperation: 'identificazione automatica', parameters: { minHeightMm: 4, openingMm: 1, minAreaMm2: 300 }, mergeGlossyHoles, regions };
}

describe('regioni unite automaticamente attraverso buchi senza dati', () => {
  it('descrive la regione unita e la segnala da verificare', () => {
    const text = describeAutoMerge(region(85, { parts: 3, holeAreaMm2: 15877, regionBoundaryFraction: 0.789 }));
    expect(text).toContain('Regione 85 unita automaticamente da 3 parti');
    expect(text).toContain('15.877 mm²');
    expect(text).toContain('da verificare');
    expect(describeAutoMerge(region(4))).toBeNull();
  });

  it('un avviso per ogni regione unita, nessun invito a ricalcolare se le impostazioni coincidono', () => {
    const regions = document([region(1), region(2, { parts: 2, holeAreaMm2: 900, regionBoundaryFraction: 0.8 })], true);
    const notices = autoMergeNotices(regions, true);
    expect(notices).toHaveLength(1);
    expect(notices[0].level).toBe('warning');
    expect(notices[0].text).toContain('Regione 2');
  });

  it('invita a ricalcolare se "prese lucide" è cambiato dopo l\'identificazione', () => {
    expect(autoMergeNotices(document([region(1)], false), true)).toEqual([expect.objectContaining({ level: 'info', text: expect.stringContaining('Ricalcola') })]);
    expect(autoMergeNotices(document([region(1)]), true)[0].text).toContain('senza "prese lucide"');
    expect(autoMergeNotices(document([region(1)], true), false)[0].text).toContain('ora disattivate');
    expect(autoMergeNotices(document([region(1)], false), false)).toEqual([]);
  });

  it('il messaggio dell\'operazione riporta gli avvisi del server', () => {
    expect(operationMessage({ operation: 'eliminazione di 3' })).toEqual({ text: 'Fatto: eliminazione di 3.', hasNotices: false });
    const message = operationMessage({
      operation: 'aggiunta della regione 90 con le regioni 47, 49 incorporate',
      notices: ['La regione 53 resta separata: solo il 12% delle sue celle è dentro il poligono (per incorporarla ne serve almeno il 90%).'],
    });
    expect(message.hasNotices).toBe(true);
    expect(message.text).toBe(
      'Fatto: aggiunta della regione 90 con le regioni 47, 49 incorporate. La regione 53 resta separata: solo il 12% delle sue celle è dentro il poligono (per incorporarla ne serve almeno il 90%).',
    );
  });
});
