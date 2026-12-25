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
import type { HoldManifest } from '../../src/api/holdApi';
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
      { routeId: 'a'.repeat(32), routeName: 'Corrente', revision: 1, status: 'Montata', holdSetId: null, holds: [hold] },
      { routeId: 'b'.repeat(32), routeName: 'Vuota', revision: 1, status: 'Completata', holdSetId: null, holds: [] },
      { routeId: 'c'.repeat(32), routeName: 'Altra', revision: 2, status: 'Montata', holdSetId: null, holds: [hold] },
    ];
    expect(toGhostRoutes(entries, 'a'.repeat(32))).toEqual([{ routeId: 'c'.repeat(32), routeName: 'Altra', holds: [hold] }]);
  });

  it('assegna a ogni via il catalogo del proprio set', () => {
    const blue = [{ id: 'Hold1', name: 'blu' }] as unknown as HoldManifest[];
    const base = { revision: 1, status: 'Montata' as const, holds: [hold] };
    const ghosts = toGhostRoutes([
      { ...base, routeId: 'b'.repeat(32), routeName: 'Blu', holdSetId: 'set-blu' },
      { ...base, routeId: 'c'.repeat(32), routeName: 'Stesso set', holdSetId: 'set-rosso' },
    ], 'a'.repeat(32), new Map([['set-blu', blue]]));
    expect(ghosts.map((ghost) => ghost.manifest)).toEqual([blue, undefined]);
  });

  it('usa i nomi delle prese distinguendo la via corrente dalle altre', () => {
    const conflict = { holdId: 'Hold1', ghostRouteId: 'altra', ghostRouteName: 'Altra', ghostHoldId: 'Hold1' };
    expect(completionProblems(['Hold2'], [conflict], (id, routeId) => `${routeId ?? 'mia'}-${id}`)).toEqual([
      'mia-Hold2: non agganciata alla parete.',
      'mia-Hold1: compenetra altra-Hold1 della via "Altra".',
    ]);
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
