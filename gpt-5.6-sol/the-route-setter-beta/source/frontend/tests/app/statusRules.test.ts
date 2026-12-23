import { describe, expect, it } from 'vitest';
import type { RevisionStatus, RevisionSummary } from '../../src/api/routeApi';
import {
  cardNewRevisionRule,
  chainLabel,
  editorRevisionOf,
  isEditableStatus,
  isHistorical,
  openRevisionOf,
  revisionActions,
  routeActions,
  STATUS_LABELS,
} from '../../src/app/statusRules';

/** Revisione minima per le regole. */
function revision(number: number, status: RevisionStatus): RevisionSummary {
  return {
    number, status, version: 1, holdCount: 0, previewUrl: null, supersededBy: null,
    createdAt: '2026-12-16T10:00:00Z', updatedAt: '2026-12-16T10:00:00Z', statusHistory: [],
  };
}

/** Via con le revisioni indicate. */
function route(...statuses: RevisionStatus[]) {
  return { revisions: statuses.map((status, index) => revision(index + 1, status)) };
}

describe('etichette e stati', () => {
  it('mostra gli stati in italiano', () => {
    expect(STATUS_LABELS).toEqual({ InCorso: 'In corso', Completata: 'Completata', Montata: 'Montata', Smontata: 'Storica' });
  });

  it('solo In corso e modificabile', () => {
    expect((['InCorso', 'Completata', 'Montata', 'Smontata'] as const).map(isEditableStatus)).toEqual([true, false, false, false]);
  });

  it('una via smontata senza revisioni aperte e storico', () => {
    expect(isHistorical({ status: 'Smontata', openRevision: null })).toBe(true);
    expect(isHistorical({ status: 'Montata', openRevision: null })).toBe(false);
    expect(isHistorical({ status: 'Smontata', openRevision: { number: 2, status: 'InCorso' } })).toBe(false);
  });
});

describe('azioni per revisione', () => {
  it('In corso: editor e completamento, nessuna transizione dal dettaglio', () => {
    const detail = route('InCorso');
    const actions = revisionActions(detail, detail.revisions[0]);
    expect(actions.edit).toBe(true);
    expect(actions.complete).toBe(true);
    expect([actions.reopen.allowed, actions.mount.allowed, actions.unmount.allowed]).toEqual([false, false, false]);
    expect(actions.remove.allowed).toBe(false);
    expect(actions.remove.reason).toMatch(/prima revisione/);
  });

  it('Completata: riapertura e montaggio', () => {
    const detail = route('Completata');
    const actions = revisionActions(detail, detail.revisions[0]);
    expect(actions.edit).toBe(false);
    expect(actions.reopen.allowed).toBe(true);
    expect(actions.mount.allowed).toBe(true);
    expect(actions.unmount.allowed).toBe(false);
  });

  it('Montata: smontabile solo senza revisioni aperte', () => {
    const alone = route('Montata');
    expect(revisionActions(alone, alone.revisions[0]).unmount).toEqual({ allowed: true, reason: null });
    const withOpen = route('Montata', 'InCorso');
    const blocked = revisionActions(withOpen, withOpen.revisions[0]).unmount;
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toMatch(/revisione 2/);
    expect(revisionActions(withOpen, withOpen.revisions[0]).remove.allowed).toBe(false);
  });

  it('le revisioni aperte successive alla prima sono eliminabili', () => {
    const detail = route('Smontata', 'Montata', 'Completata');
    expect(revisionActions(detail, detail.revisions[2]).remove.allowed).toBe(true);
    expect(revisionActions(detail, detail.revisions[0]).remove.allowed).toBe(false);
    expect(revisionActions(detail, detail.revisions[1]).remove.allowed).toBe(false);
  });

  it('Smontata: solo consultazione', () => {
    const detail = route('Smontata');
    const actions = revisionActions(detail, detail.revisions[0]);
    expect([actions.edit, actions.complete, actions.reopen.allowed, actions.mount.allowed, actions.unmount.allowed, actions.remove.allowed])
      .toEqual([false, false, false, false, false, false]);
  });
});

describe('azioni per via', () => {
  it.each<[RevisionStatus[], boolean, boolean]>([
    [['InCorso'], false, true],
    [['Completata'], false, true],
    [['Montata'], true, false],
    [['Smontata', 'Montata'], true, false],
    [['Montata', 'InCorso'], false, false],
    [['Montata', 'Completata'], false, false],
    [['Smontata'], false, false],
  ])('%j: nuova revisione %s, eliminazione %s', (statuses, createRevision, remove) => {
    const actions = routeActions(route(...statuses));
    expect(actions.createRevision.allowed).toBe(createRevision);
    expect(actions.remove.allowed).toBe(remove);
    if (!createRevision) expect(actions.createRevision.reason).toBeTruthy();
  });

  it('spiega che una via smontata resta storico', () => {
    expect(routeActions(route('Smontata')).createRevision.reason).toMatch(/storico/);
  });

  it('trova la revisione aperta', () => {
    expect(openRevisionOf(route('Montata', 'Completata'))?.number).toBe(2);
    expect(openRevisionOf(route('Montata'))).toBeNull();
  });
});

describe('schede delle vie', () => {
  it('aprono nell\'editor la revisione aperta, altrimenti quella corrente', () => {
    expect(editorRevisionOf({ openRevision: { number: 3 }, currentRevision: 2 })).toBe(3);
    expect(editorRevisionOf({ openRevision: null, currentRevision: 2 })).toBe(2);
  });

  it('ammettono "Nuova revisione" solo per una via montata senza revisioni aperte', () => {
    expect(cardNewRevisionRule({ status: 'Montata', openRevision: null })).toEqual({ allowed: true, reason: null });
    expect(cardNewRevisionRule({ status: 'Montata', openRevision: { number: 3 } }).reason).toMatch(/revisione 3 e gia aperta/);
    expect(cardNewRevisionRule({ status: 'InCorso', openRevision: null }).reason).toMatch(/solo da una via montata/);
    expect(cardNewRevisionRule({ status: 'Completata', openRevision: null }).allowed).toBe(false);
    expect(cardNewRevisionRule({ status: 'Smontata', openRevision: null }).reason).toMatch(/storico/);
  });

  it('mostrano il numero della catena solo se indicato', () => {
    expect(chainLabel(' 12A ')).toBe('Catena 12A');
    expect(chainLabel('')).toBeNull();
    expect(chainLabel('   ')).toBeNull();
  });
});
