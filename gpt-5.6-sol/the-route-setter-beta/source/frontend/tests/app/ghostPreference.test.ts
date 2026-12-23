import { describe, expect, it } from 'vitest';
import {
  completionProblems,
  conflictCountLabel,
  GHOST_PREFERENCE_KEY,
  readGhostPreference,
  savedWithConflictsMessage,
  toGhostRoutes,
  writeGhostPreference,
  type PreferenceStorage,
} from '../../src/editor/ghostPreference';
import type { PlacedHoldsEntry } from '../../src/api/routeApi';
import type { HoldPlacement } from '../../src/routes/routeTypes';

/** Storage in memoria. */
function memoryStorage(): PreferenceStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
  };
}

const hold: HoldPlacement = {
  holdId: 'Hold1', physicalState: 'attached', position: [0, 1, 0], rotation: [0, 0, 0, 1],
  attachmentNormal: [0, 0, 1], contactPoint: [0, 1, 0], contactFeatureId: 3, twistRadians: 0,
};

describe('preferenza "Mostra altre vie"', () => {
  it('parte nascosta e ricorda la scelta', () => {
    const storage = memoryStorage();
    expect(readGhostPreference(storage)).toBe(false);
    writeGhostPreference(storage, true);
    expect(storage.values.get(GHOST_PREFERENCE_KEY)).toBe('true');
    expect(readGhostPreference(storage)).toBe(true);
    writeGhostPreference(storage, false);
    expect(readGhostPreference(storage)).toBe(false);
  });

  it('tollera storage assente o inaccessibile', () => {
    const broken: PreferenceStorage = {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('quota'); },
    };
    expect(readGhostPreference(null)).toBe(false);
    expect(readGhostPreference(broken)).toBe(false);
    expect(() => writeGhostPreference(broken, true)).not.toThrow();
  });
});

describe('ombre e blocco del completamento', () => {
  it('esclude la via corrente e le vie senza prese', () => {
    const entries: PlacedHoldsEntry[] = [
      { routeId: 'a'.repeat(32), routeName: 'Corrente', revision: 1, status: 'Montata', holds: [hold] },
      { routeId: 'b'.repeat(32), routeName: 'Vuota', revision: 1, status: 'Completata', holds: [] },
      { routeId: 'c'.repeat(32), routeName: 'Altra', revision: 2, status: 'Montata', holds: [hold] },
    ];
    expect(toGhostRoutes(entries, 'a'.repeat(32))).toEqual([{ routeId: 'c'.repeat(32), routeName: 'Altra', holds: [hold] }]);
  });

  it('elenca prese non agganciate e compenetrazioni con le vie coinvolte', () => {
    expect(completionProblems(['Hold2'], [
      { holdId: 'Hold1', ghostRouteId: 'c'.repeat(32), ghostRouteName: 'Altra', ghostHoldId: 'Hold4' },
    ])).toEqual([
      'Hold2: non agganciata alla parete.',
      'Hold1: compenetra Hold4 della via "Altra".',
    ]);
    expect(completionProblems([], [])).toEqual([]);
  });

  it('descrive il contatore delle compenetrazioni', () => {
    expect(conflictCountLabel(0)).toBe('Nessuna compenetrazione con altre vie');
    expect(conflictCountLabel(1)).toBe('1 compenetrazione con altre vie');
    expect(conflictCountLabel(3)).toBe('3 compenetrazioni con altre vie');
  });

  it('avverte al salvataggio che le compenetrazioni bloccano il completamento', () => {
    expect(savedWithConflictsMessage(1)).toBe('La via contiene 1 compenetrazione con altre vie: non potra essere completata finche resta.');
    expect(savedWithConflictsMessage(2)).toBe('La via contiene 2 compenetrazioni con altre vie: non potra essere completata finche restano.');
  });
});
