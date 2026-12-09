import { describe, expect, it, vi } from 'vitest';
import { HoldOverlay, layoutHoldControls, type HoldOverlayActions } from '../../src/interaction/holdOverlay';
import type { InteractionSnapshot } from '../../src/interaction/interactionTypes';

describe('CON04 geometria e cleanup overlay', () => {
  it('posiziona le frecce sul bounding box, non sul contatto asimmetrico', () => {
    const overlay = Object.create(HoldOverlay.prototype) as HoldOverlay;
    const moveStyle = { left: '', top: '', setProperty: vi.fn() };
    const rotationStyle = { left: '', top: '' };
    const menuStyle = { left: '', top: '' };
    Object.assign(overlay, {
      container: { clientWidth: 800, clientHeight: 600 },
      menu: { offsetWidth: 260, offsetHeight: 36, style: menuStyle },
      moveHandles: { style: moveStyle, firstElementChild: { offsetWidth: 32 } },
      rotationHandles: { style: rotationStyle },
    });
    const snapshot = { mode: 'idle', selected: {
      id: 'Hold1', physicalState: 'attached', contactScreenPoint: { x: 125, y: 180 },
      screenBounds: { left: 100, right: 300, top: 120, bottom: 220, visible: true },
    } } as InteractionSnapshot;
    (overlay as unknown as { positionHandles(snapshot: InteractionSnapshot): void }).positionHandles(snapshot);
    expect(moveStyle.left).toBe('200px');
    expect(moveStyle.top).toBe('170px');
    expect(moveStyle.setProperty.mock.calls).toEqual([['--hold-half-width', '100px'], ['--hold-half-height', '50px']]);
    expect(rotationStyle).toEqual({ left: '125px', top: '180px' });
    expect(menuStyle).toEqual({ left: '70px', top: '76px' });
  });

  it.each([
    ['piede', { left: 390, right: 410, top: 295, bottom: 305 }],
    ['pinza', { left: 300, right: 500, top: 200, bottom: 380 }],
    ['presa vicina al bordo alto', { left: 300, right: 500, top: 10, bottom: 150 }],
    ['macro visto da vicino', { left: -400, right: 1300, top: -250, bottom: 900 }],
  ])('in Sposta separa popup e freccia su e tiene le frecce nel contenitore: %s', (_name, bounds) => {
    const container = { width: 800, height: 600 };
    const menu = { width: 260, height: 36 };
    const layout = layoutHoldControls(bounds, container, menu, true, 32);
    // Geometria applicata dal CSS: ogni freccia dista 8 px dal riquadro ed e larga 32 px.
    const arrows = {
      up: { left: layout.centerX - 16, right: layout.centerX + 16, top: layout.centerY - layout.halfHeight - 40, bottom: layout.centerY - layout.halfHeight - 8 },
      down: { left: layout.centerX - 16, right: layout.centerX + 16, top: layout.centerY + layout.halfHeight + 8, bottom: layout.centerY + layout.halfHeight + 40 },
      left: { left: layout.centerX - layout.halfWidth - 40, right: layout.centerX - layout.halfWidth - 8, top: layout.centerY - 16, bottom: layout.centerY + 16 },
      right: { left: layout.centerX + layout.halfWidth + 8, right: layout.centerX + layout.halfWidth + 40, top: layout.centerY - 16, bottom: layout.centerY + 16 },
    };
    for (const arrow of Object.values(arrows)) {
      expect(arrow.left).toBeGreaterThanOrEqual(0);
      expect(arrow.top).toBeGreaterThanOrEqual(0);
      expect(arrow.right).toBeLessThanOrEqual(container.width);
      expect(arrow.bottom).toBeLessThanOrEqual(container.height);
    }
    // Il popup resta interamente sopra la freccia "su", dentro il contenitore.
    expect(layout.menuTop).toBeGreaterThanOrEqual(0);
    expect(layout.menuTop + menu.height).toBeLessThanOrEqual(arrows.up.top);
    expect(layout.menuLeft).toBeGreaterThanOrEqual(0);
    expect(layout.menuLeft + menu.width).toBeLessThanOrEqual(container.width);
  });

  it('fuori da Sposta lascia il popup subito sopra la presa', () => {
    const layout = layoutHoldControls({ left: 300, right: 500, top: 200, bottom: 380 }, { width: 800, height: 600 }, { width: 260, height: 36 }, false);
    expect(layout).toMatchObject({ menuLeft: 270, menuTop: 156, centerX: 400, centerY: 290, halfWidth: 100, halfHeight: 90 });
  });

  it('rilascia la rotazione prima di lostpointercapture senza ricorsione o doppio rollback', () => {
    const overlay = Object.create(HoldOverlay.prototype) as HoldOverlay;
    const cancel = vi.fn();
    const release = vi.fn(() => overlay.cancel());
    Object.assign(overlay, {
      actions: { cancelTransformDrag: cancel } as unknown as HoldOverlayActions,
      rotationPointer: { id: 1, dragged: true, element: { hasPointerCapture: () => true, releasePointerCapture: release } },
      movePointer: null, moveFrame: null, rotationFrame: null,
    });
    (overlay as unknown as { finishRotation(cancel: boolean): void }).finishRotation(false);
    expect(release).toHaveBeenCalledOnce();
    // Il solo cancel esplicito simulato dal listener esterno effettua il rollback.
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('mantiene pointer capture fuori canvas fino al flush del pointerup e cancella il RAF pendente', () => {
    const overlay = Object.create(HoldOverlay.prototype) as HoldOverlay;
    const handle = new EventTarget();
    let captured = false;
    const release = vi.fn(() => {
      captured = false;
      handle.dispatchEvent(new Event('lostpointercapture'));
    });
    Object.assign(handle, {
      dataset: { move: 'up' },
      setPointerCapture: vi.fn(() => { captured = true; }),
      hasPointerCapture: () => captured,
      releasePointerCapture: release,
    });
    const update = vi.fn(() => { expect(captured).toBe(true); });
    const commit = vi.fn(() => ({ status: 'invalid-endpoint', reason: 'no-surface' }));
    const cancel = vi.fn();
    const cancelFrame = vi.fn();
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 7));
    vi.stubGlobal('cancelAnimationFrame', cancelFrame);
    Object.assign(overlay, {
      container: { getBoundingClientRect: () => ({ left: 100, top: 80 }) },
      moveHandles: { querySelectorAll: () => [handle] },
      actions: { beginMoveDrag: () => ({ status: 'previewing' }), updateMoveDrag: update,
        commitMoveDrag: commit, cancelTransformDrag: cancel, feedback: vi.fn() },
      movePointer: null, moveFrame: null,
    });
    /** Invia coordinate client anche esterne al canvas mantenendo lo stesso puntatore. */
    const dispatch = (type: string, y: number): void => {
      handle.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
        pointerId: 9, pointerType: 'mouse', button: 0, clientX: 300, clientY: y,
      }));
    };
    try {
      (overlay as unknown as { bindMoveHandles(): void }).bindMoveHandles();
      dispatch('pointerdown', 300);
      dispatch('pointermove', 5);
      expect(captured).toBe(true);
      expect(update).not.toHaveBeenCalled();
      dispatch('pointerup', 6);
      expect(update).toHaveBeenCalledOnce();
      expect(update).toHaveBeenCalledWith({ x: 200, y: -74 }, 9);
      expect(commit).toHaveBeenCalledWith(9);
      expect(cancel).not.toHaveBeenCalled();
      expect(cancelFrame).toHaveBeenCalledWith(7);
      expect(release).toHaveBeenCalledOnce();
      expect(captured).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
