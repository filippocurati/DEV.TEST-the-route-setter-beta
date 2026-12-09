import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import {
  addTwistAroundNormal,
  isWithinSnapDistance,
  orientationFromNormal,
  projectAxisOnTangent,
  resolveContactNormal,
  selectDeterministicContact,
  transportOrientationToNormal,
  twistFromOrientation,
} from '../../src/physics/snapMath';

describe('snap deterministico', () => {
  it('applica la soglia inclusiva di 5 cm', () => {
    expect(isWithinSnapDistance(0)).toBe(true);
    expect(isWithinSnapDistance(0.05)).toBe(true);
    expect(isWithinSnapDistance(0.050001)).toBe(false);
    expect(isWithinSnapDistance(-0.01)).toBe(false);
  });

  it('seleziona il contatto più vicino e usa featureId come tie-break', () => {
    const selected = selectDeterministicContact([
      { distance: 0.03, featureId: 8, label: 'later' },
      { distance: 0.02, featureId: 4, label: 'higher-id' },
      { distance: 0.02, featureId: 2, label: 'winner' },
    ]);

    expect(selected?.label).toBe('winner');
  });

  it('usa fallback normale triangolo, ultima valida e asse mondo', () => {
    expect(resolveContactNormal(new Vector3(0, 1, 0), new Vector3(1, 0, 0)).toArray()).toEqual([0, 1, 0]);
    expect(resolveContactNormal(new Vector3(), new Vector3(1, 0, 0)).toArray()).toEqual([1, 0, 0]);
    expect(resolveContactNormal(new Vector3(), new Vector3()).toArray()).toEqual([0, 0, 1]);
  });

  it('proietta gli assi sul piano tangente con fallback', () => {
    const normal = new Vector3(0, 0, 1);
    const tangent = projectAxisOnTangent(new Vector3(1, 1, 1), normal, new Vector3(1, 0, 0));
    const fallback = projectAxisOnTangent(new Vector3(0, 0, 1), normal, new Vector3(0, 1, 0));

    expect(tangent.dot(normal)).toBeCloseTo(0);
    expect(tangent.length()).toBeCloseTo(1);
    expect(fallback.toArray()).toEqual([0, 1, 0]);
  });

  it('allinea +Z alla normale e ruota soltanto attorno ad essa', () => {
    const normal = new Vector3(0, 1, 0);
    const orientation = orientationFromNormal(normal);
    const aligned = new Vector3(0, 0, 1).applyQuaternion(orientation);
    const twisted = addTwistAroundNormal(orientation, normal, Math.PI / 180);
    const relative = twisted.clone().multiply(orientation.clone().invert());

    expect(aligned.distanceTo(normal)).toBeLessThan(1e-6);
    expect(2 * Math.acos(Math.min(1, Math.abs(relative.w)))).toBeCloseTo(Math.PI / 180, 6);
  });

  it('mantiene orientamento normalizzato', () => {
    const result = addTwistAroundNormal(new Quaternion(), new Vector3(0, 0, 1), Math.PI / 3);
    expect(result.length()).toBeCloseTo(1);
  });

  it('trasporta il twist visivo sulla nuova normale con la rotazione minima', () => {
    const from = new Vector3(0, 0, 1);
    const to = new Vector3(1, 0, 0);
    const initial = orientationFromNormal(from, Math.PI / 4);
    const transported = transportOrientationToNormal(initial, from, to);

    expect(new Vector3(0, 0, 1).applyQuaternion(transported).distanceTo(to)).toBeLessThan(1e-6);
    expect(transported.length()).toBeCloseTo(1);
    expect(twistFromOrientation(transported, to)).toBeCloseTo(Math.PI / 4, 6);
  });

  it('lascia invariata la presa su una parete verticale rivolta a +Z', () => {
    const orientation = orientationFromNormal(new Vector3(0, 0, 1));
    expect(Math.abs(orientation.w)).toBeCloseTo(1, 12);
    expect(Math.hypot(orientation.x, orientation.y, orientation.z)).toBeLessThan(1e-12);
  });

  it.each([
    ['strapiombo 40 gradi', new Vector3(0, -Math.sin(0.698), Math.cos(0.698))],
    ['placca', new Vector3(0, Math.sin(0.2), Math.cos(0.2))],
    ['faccia di piramide appesa al tetto', new Vector3(0.6, -0.75, 0.28).normalize()],
    ['faccia opposta della piramide', new Vector3(-0.6, -0.75, -0.28).normalize()],
    ['faccia obliqua di un volume', new Vector3(-0.5, 0.3, 0.81).normalize()],
    ['parete rivolta all indietro', new Vector3(0.2, 0.1, -0.97).normalize()],
  ])('tiene il sopra della presa verso l alto del mondo su %s', (_name, normal) => {
    const orientation = orientationFromNormal(normal);
    const right = new Vector3(1, 0, 0).applyQuaternion(orientation);
    const up = new Vector3(0, 1, 0).applyQuaternion(orientation);
    expect(new Vector3(0, 0, 1).applyQuaternion(orientation).distanceTo(normal)).toBeLessThan(1e-6);
    // Nessun rollio spurio: il lato destro resta orizzontale e il sopra e il piu alto possibile.
    expect(right.y).toBeCloseTo(0, 6);
    expect(up.y).toBeCloseTo(Math.hypot(normal.x, normal.z), 6);
  });

  it('su tetto e pavimento prosegue per continuita strapiombo e placca', () => {
    const roofUp = new Vector3(0, 1, 0).applyQuaternion(orientationFromNormal(new Vector3(0, -1, 0)));
    const floorUp = new Vector3(0, 1, 0).applyQuaternion(orientationFromNormal(new Vector3(0, 1, 0)));
    expect(roofUp.distanceTo(new Vector3(0, 0, 1))).toBeLessThan(1e-6);
    expect(floorUp.distanceTo(new Vector3(0, 0, -1))).toBeLessThan(1e-6);
    // Appena prima della soglia verticale lo strapiombo quasi orizzontale da lo stesso risultato.
    const steep = new Vector3(0, -Math.cos(0.05), Math.sin(0.05));
    const steepUp = new Vector3(0, 1, 0).applyQuaternion(orientationFromNormal(steep));
    expect(steepUp.angleTo(roofUp)).toBeLessThan(0.051);
    const nearRoof = new Vector3(0.01, -1, 0.01).normalize();
    expect(new Vector3(0, 0, 1).applyQuaternion(orientationFromNormal(nearRoof)).distanceTo(nearRoof)).toBeLessThan(1e-6);
  });

  it.each([
    new Vector3(0, 0, 1), new Vector3(0, -1, 0), new Vector3(0, 1, 0),
    new Vector3(0.6, -0.75, 0.28).normalize(), new Vector3(-1, 0, 0),
  ])('ricava lo stesso twist applicato sulla normale %o', (normal) => {
    for (const twist of [0, 0.3, -1.2, 3]) {
      expect(twistFromOrientation(orientationFromNormal(normal, twist), normal)).toBeCloseTo(twist, 6);
    }
    // Il trasporto fra facce durante il drag resta coerente con la base canonica della nuova normale.
    const from = new Vector3(0, 0, 1);
    const transported = transportOrientationToNormal(orientationFromNormal(from, 0.4), from, normal);
    const rebuilt = orientationFromNormal(normal, twistFromOrientation(transported, normal));
    expect(rebuilt.angleTo(transported)).toBeLessThan(1e-5);
  });
});
