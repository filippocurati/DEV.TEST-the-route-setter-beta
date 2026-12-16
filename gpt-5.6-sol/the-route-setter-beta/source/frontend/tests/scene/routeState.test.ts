import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { orientationFromNormal } from '../../src/physics/snapMath';
import type { HoldPlacement } from '../../src/routes/routeTypes';
import { parseCameraPlacement, parseHoldPlacement, toHoldPlacement } from '../../src/scene/routeState';

const NORMAL = new Vector3(0.3, -0.2, 0.9).normalize();
const ROTATION = orientationFromNormal(NORMAL, 0.4);

/** Posa agganciata valida su una superficie inclinata. */
function attached(): HoldPlacement {
  return toHoldPlacement('Hold3', {
    physicalState: 'attached',
    position: { x: 1, y: 2, z: 0.3 },
    rotation: ROTATION,
    attachmentNormal: NORMAL,
    contactPoint: new Vector3(1, 2, 0.3),
    contactFeatureId: 17,
    twistRadians: 0.4,
  });
}

describe('serializzazione delle pose della via', () => {
  it('conserva tutti i campi in un round trip JSON e ricava la normale corrente dall asse +Z', () => {
    const placement = attached();
    expect(placement).toEqual({
      holdId: 'Hold3', physicalState: 'attached', position: [1, 2, 0.3],
      rotation: [ROTATION.x, ROTATION.y, ROTATION.z, ROTATION.w],
      attachmentNormal: [NORMAL.x, NORMAL.y, NORMAL.z], contactPoint: [1, 2, 0.3], contactFeatureId: 17, twistRadians: 0.4,
    });
    const parsed = parseHoldPlacement(JSON.parse(JSON.stringify(placement)))!;
    expect(parsed.position.toArray()).toEqual([1, 2, 0.3]);
    expect(parsed.rotation.angleTo(ROTATION)).toBeLessThan(1e-7);
    expect(parsed.currentNormal.distanceTo(NORMAL)).toBeLessThan(1e-7);
    expect(parsed.attachmentNormal!.distanceTo(NORMAL)).toBeLessThan(1e-12);
    expect(parsed).toMatchObject({ holdId: 'Hold3', physicalState: 'attached', contactFeatureId: 17, twistRadians: 0.4 });
  });

  it('usa +Z world come normale corrente della presa sganciata', () => {
    const parsed = parseHoldPlacement({
      holdId: 'Hold1', physicalState: 'detached', position: [0, 0, 2], rotation: [0, 0, 0, 2],
      attachmentNormal: null, contactPoint: null, contactFeatureId: null, twistRadians: 0,
    })!;
    expect(parsed.currentNormal.toArray()).toEqual([0, 0, 1]);
    // Il quaternione salvato viene normalizzato.
    expect(parsed.rotation.equals(new Quaternion())).toBe(true);
  });

  it.each([
    ['identificativo vuoto', { holdId: '' }],
    ['stato sconosciuto', { physicalState: 'floating' }],
    ['posizione non finita', { position: [0, Number.NaN, 0] }],
    ['posizione incompleta', { position: [0, 0] }],
    ['quaternione nullo', { rotation: [0, 0, 0, 0] }],
    ['normale nulla', { attachmentNormal: [0, 0, 0] }],
    ['twist non finito', { twistRadians: Number.POSITIVE_INFINITY }],
    ['feature negativa', { contactFeatureId: -1 }],
    ['agganciata senza contatto', { contactPoint: null }],
    ['agganciata senza normale', { attachmentNormal: null }],
  ])('rifiuta una posa con %s', (_name, patch) => {
    expect(parseHoldPlacement({ ...attached(), ...patch } as unknown as HoldPlacement)).toBeNull();
  });

  it('accetta camera valide e scarta quelle degeneri', () => {
    expect(parseCameraPlacement(null)).toBeNull();
    expect(parseCameraPlacement({ position: [0, 1, 5], target: [0, 1, 5] })).toBeNull();
    expect(parseCameraPlacement({ position: [0, 1, Number.NaN], target: [0, 1, 0] })).toBeNull();
    const camera = parseCameraPlacement({ position: [0, 1, 5], target: [0, 1, 0] })!;
    expect([camera.position.toArray(), camera.target.toArray()]).toEqual([[0, 1, 5], [0, 1, 0]]);
  });
});
