import { describe, expect, it } from 'vitest';
import {
  buildRevisionComparison,
  changedHolds,
  cssColor,
  REVISION_COLORS,
  missingHoldIds,
  missingHolds,
  revisionColor,
  samePose,
  toRevisionOverlay,
} from '../../src/editor/revisionComparison';
import type { HoldPlacement } from '../../src/routes/routeTypes';

/** Presa agganciata nella posizione indicata, con rotazione attorno a Z dell'angolo dato. */
function hold(holdId: string, x: number, y = 1, angle = 0): HoldPlacement {
  return {
    holdId, physicalState: 'attached', position: [x, y, 0], rotation: [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)],
    attachmentNormal: [0, 0, 1], contactPoint: [x, y, 0], contactFeatureId: 1, twistRadians: angle,
  };
}

describe('stessa posa', () => {
  it('confronta presa, posizione entro 1 mm e orientamento entro circa mezzo grado', () => {
    expect(samePose(hold('Hold1', 0), hold('Hold1', 0.0009))).toBe(true);
    expect(samePose(hold('Hold1', 0), hold('Hold1', 0.0011))).toBe(false);
    expect(samePose(hold('Hold1', 0), hold('Hold2', 0))).toBe(false);
    expect(samePose(hold('Hold1', 0, 1, 0), hold('Hold1', 0, 1, 0.005))).toBe(true);
    expect(samePose(hold('Hold1', 0, 1, 0), hold('Hold1', 0, 1, 0.02))).toBe(false);
  });

  it('tratta q e -q come la stessa rotazione', () => {
    const base = hold('Hold1', 0, 1, 0.3);
    const flipped: HoldPlacement = { ...base, rotation: base.rotation.map((value) => -value) as unknown as HoldPlacement['rotation'] };
    expect(samePose(base, flipped)).toBe(true);
  });
});

describe('prese cambiate fra revisioni', () => {
  it('tiene solo le prese assenti dalla via in lavorazione o in posa diversa', () => {
    const current = [hold('Hold1', 0), hold('Hold2', 1)];
    const revision = [hold('Hold1', 0), hold('Hold2', 1.5), hold('Hold3', 2)];
    expect(changedHolds(revision, current).map((placement) => placement.holdId)).toEqual(['Hold2', 'Hold3']);
    expect(changedHolds(current, current)).toEqual([]);
  });

  it('indica le prese della via in lavorazione assenti o spostate nella revisione', () => {
    const current = [hold('Hold1', 0), hold('Hold2', 1), hold('Hold5', 4)];
    const revision = [hold('Hold1', 0), hold('Hold2', 1.5), hold('Hold3', 2)];
    expect(missingHolds(current, revision).map((placement) => placement.holdId)).toEqual(['Hold2', 'Hold5']);
    expect(missingHolds(current, current)).toEqual([]);
  });

  it('costruisce la legenda dalla revisione piu recente con colori diversi', () => {
    const current = [hold('Hold1', 0)];
    const entries = buildRevisionComparison([
      { number: 1, status: 'Smontata', holds: [hold('Hold1', 0)] },
      { number: 2, status: 'Montata', holds: [hold('Hold1', 0.5), hold('Hold4', 3)] },
    ], current);
    expect(entries.map((entry) => [
      entry.revision, entry.status, entry.cssColor, entry.changedHolds.length, entry.missingHolds.length, entry.totalHolds,
    ])).toEqual([
      [2, 'Montata', '#3b82f6', 2, 1, 2],
      [1, 'Smontata', '#22c55e', 0, 0, 1],
    ]);
    // Si confronta una revisione alla volta: le sue prese diverse e le prese della via che non ha.
    expect(toRevisionOverlay(entries[0])).toEqual({ revision: 2, color: 0x3b82f6, holds: entries[0].changedHolds });
    expect(missingHoldIds(entries[0])).toEqual(['Hold1']);
    expect(toRevisionOverlay(entries[1])).toEqual({ revision: 1, color: 0x22c55e, holds: [] });
    expect(missingHoldIds(entries[1])).toEqual([]);
  });

  it('assegna colori distinti e ciclici oltre la tavolozza', () => {
    expect(new Set(REVISION_COLORS).size).toBe(REVISION_COLORS.length);
    expect(revisionColor(REVISION_COLORS.length)).toBe(REVISION_COLORS[0]);
    expect(cssColor(0x00aa05)).toBe('#00aa05');
    // Nessun colore coincide con il grigio delle prese attenuate o con i rossi delle prese non presenti e delle compenetrazioni.
    expect(REVISION_COLORS).not.toContain(0x9aa0a6);
    expect(REVISION_COLORS).not.toContain(0xe11d1d);
    expect(REVISION_COLORS).not.toContain(0xff2a1a);
  });
});
