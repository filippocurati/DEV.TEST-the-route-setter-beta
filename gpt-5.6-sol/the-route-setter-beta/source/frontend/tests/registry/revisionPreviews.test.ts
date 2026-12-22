import { describe, expect, it } from 'vitest';
import type { RevisionStatus, RevisionSummary } from '../../src/api/routeApi';
import { hasPreviousRevisions, previousRevisions } from '../../src/registry/revisionPreviewsDialog';

/** Revisione minima per l'elenco delle anteprime. */
function revision(number: number, status: RevisionStatus): RevisionSummary {
  return {
    number, status, version: 1, holdCount: 0, previewUrl: null, supersededBy: null,
    createdAt: '2026-12-22T10:00:00Z', updatedAt: '2026-12-22T10:00:00Z', statusHistory: [],
  };
}

describe('anteprime delle revisioni precedenti', () => {
  it('elenca le revisioni sotto quella aperta dalla scheda, dalla piu recente', () => {
    const revisions = [revision(1, 'Smontata'), revision(3, 'InCorso'), revision(2, 'Montata')];
    expect(previousRevisions(revisions, 3).map((item) => item.number)).toEqual([2, 1]);
    expect(previousRevisions(revisions, 1)).toEqual([]);
  });

  it('mostra il pulsante solo se la scheda apre una revisione successiva alla prima', () => {
    expect(hasPreviousRevisions({ openRevision: { number: 2, status: 'InCorso' }, currentRevision: 1 })).toBe(true);
    expect(hasPreviousRevisions({ openRevision: null, currentRevision: 2 })).toBe(true);
    expect(hasPreviousRevisions({ openRevision: { number: 1, status: 'Completata' }, currentRevision: 1 })).toBe(false);
    expect(hasPreviousRevisions({ openRevision: null, currentRevision: 1 })).toBe(false);
  });
});
