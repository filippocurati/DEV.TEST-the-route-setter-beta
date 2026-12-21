import { describe, expect, it } from 'vitest';
import type { HoldSet } from '../../src/api/holdSetApi';
import {
  clampTolerance, EMPTY_SET_FILTER, filterHoldSets, hasActiveFilters, normalizeSearchText, resultCountLabel, toleranceLabel,
} from '../../src/views/setFilters';

/** Crea un set di prova. */
function holdSet(id: string, name: string, description: string, color: string): HoldSet {
  return { id, name, description, color, holdCount: 3, createdAt: '2026-12-01T10:00:00Z' };
}

const sets = [
  holdSet('set-giallo', 'Gialli tecnici', 'Tacche, liste e réglette per dita forti', '#F2C200'),
  holdSet('set-rosso', 'Rossi atletici', 'Maniglioni, pinze e rovesci', '#D92B2B'),
  holdSet('set-blu', 'Blu', 'Svasi, macro e forme tonde', '#2D6FD6'),
  holdSet('set-verde', 'Verdi volumi', '', '#2FA84F'),
];
const ids = (result: readonly HoldSet[]) => result.map((set) => set.id);

describe('filtro testuale', () => {
  it('normalizza maiuscole, accenti e spazi', () => {
    expect(normalizeSearchText('  Régletté   PER\tdita ')).toBe('reglette per dita');
  });

  it('cerca in nome e descrizione senza distinguere maiuscole e accenti', () => {
    expect(ids(filterHoldSets(sets, { ...EMPTY_SET_FILTER, text: 'REGLETTE' }))).toEqual(['set-giallo']);
    expect(ids(filterHoldSets(sets, { ...EMPTY_SET_FILTER, text: 'volumi' }))).toEqual(['set-verde']);
    expect(ids(filterHoldSets(sets, { ...EMPTY_SET_FILTER, text: 'pinze rossi' }))).toEqual(['set-rosso']);
    expect(ids(filterHoldSets(sets, { ...EMPTY_SET_FILTER, text: 'pinze blu' }))).toEqual([]);
    expect(ids(filterHoldSets(sets, EMPTY_SET_FILTER))).toEqual(ids(sets));
  });
});

describe('filtro colore con tolleranza', () => {
  it('trova colori simili, non solo identici, ordinati per somiglianza', () => {
    // Un giallo piu caldo e un rosso piu scuro restano riconosciuti con la tolleranza predefinita.
    expect(ids(filterHoldSets(sets, { ...EMPTY_SET_FILTER, color: '#FFCC00' }))).toEqual(['set-giallo']);
    expect(ids(filterHoldSets(sets, { ...EMPTY_SET_FILTER, color: '#B5161F' }))).toEqual(['set-rosso']);
    expect(ids(filterHoldSets(sets, { ...EMPTY_SET_FILTER, color: '#2A9AC0' }))).toEqual(['set-blu']);
  });

  it('una tolleranza stretta esclude i colori lontani, una ampia li include', () => {
    expect(ids(filterHoldSets(sets, { text: '', color: '#2A9AC0', tolerance: 5 }))).toEqual([]);
    const wide = ids(filterHoldSets(sets, { text: '', color: '#F2C200', tolerance: 50 }));
    expect(wide[0]).toBe('set-giallo');
    expect(wide).toContain('set-verde');
  });

  it('combina testo e colore', () => {
    expect(ids(filterHoldSets(sets, { text: 'macro', color: '#F2C200', tolerance: 20 }))).toEqual([]);
    expect(ids(filterHoldSets(sets, { text: 'macro', color: '#3366CC', tolerance: 20 }))).toEqual(['set-blu']);
  });
});

describe('supporto ai controlli', () => {
  it('riconosce i filtri attivi e limita la tolleranza', () => {
    expect(hasActiveFilters(EMPTY_SET_FILTER)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_SET_FILTER, text: '  ' })).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_SET_FILTER, color: '#000000' })).toBe(true);
    expect(clampTolerance(1)).toBe(5);
    expect(clampTolerance(99)).toBe(50);
    expect(clampTolerance(Number.NaN)).toBe(20);
    expect(toleranceLabel(8)).toBe('Molto simile');
    expect(toleranceLabel(45)).toBe('Ampia');
    expect(resultCountLabel(4, 4)).toBe('4 set');
    expect(resultCountLabel(1, 4)).toBe('1 di 4 set');
  });
});
