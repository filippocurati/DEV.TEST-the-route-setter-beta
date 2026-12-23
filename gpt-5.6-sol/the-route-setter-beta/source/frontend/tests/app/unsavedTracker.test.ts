import { describe, expect, it } from 'vitest';
import { UnsavedTracker } from '../../src/app/unsavedTracker';

describe('tracciamento delle modifiche non salvate', () => {
  it('parte pulito dal contatore della scena appena ripristinata', () => {
    const tracker = new UnsavedTracker(0);
    expect(tracker.dirty).toBe(false);
    expect(tracker.snapshot()).toEqual({ dirty: false, state: 'clean', label: 'Tutto salvato' });
  });

  it('una mutazione confermata rende la via non salvata e il salvataggio la riallinea', () => {
    const tracker = new UnsavedTracker(0);
    tracker.update(2);
    expect(tracker.snapshot()).toMatchObject({ dirty: true, state: 'dirty', label: 'Modifiche non salvate' });
    const captured = tracker.beginSave();
    expect(captured).toBe(2);
    expect(tracker.snapshot().state).toBe('saving');
    tracker.completeSave(captured);
    expect(tracker.dirty).toBe(false);
  });

  it('una modifica durante il salvataggio resta non salvata', () => {
    const tracker = new UnsavedTracker(5);
    tracker.update(6);
    const captured = tracker.beginSave();
    tracker.update(7);
    tracker.completeSave(captured);
    expect(tracker.dirty).toBe(true);
    expect(tracker.snapshot().state).toBe('dirty');
  });

  it('un salvataggio fallito lascia le modifiche da salvare', () => {
    const tracker = new UnsavedTracker(0);
    tracker.update(1);
    tracker.beginSave();
    tracker.failSave();
    expect(tracker.snapshot()).toMatchObject({ dirty: true, state: 'error' });
    tracker.completeSave(tracker.beginSave());
    expect(tracker.snapshot().state).toBe('clean');
  });

  it('in sola lettura non risulta mai non salvato', () => {
    const tracker = new UnsavedTracker(3, true);
    tracker.update(10);
    expect(tracker.dirty).toBe(false);
    expect(tracker.snapshot()).toEqual({ dirty: false, state: 'readonly', label: 'Sola lettura' });
  });
});
