import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { PhysicsWorld, type KinematicPhysicsObject } from '../../src/physics/physicsWorld';

const PANEL = {
  vertices: new Float32Array([-2, -2, 0, 2, -2, 0, 2, 2, 0, -2, 2, 0]),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};
const ORIENTATIONS = [
  { name: 'pannello verticale', rotation: new Quaternion() },
  { name: 'pannello inclinato', rotation: new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 0.73) },
];

let physics: PhysicsWorld | undefined;

afterEach(() => {
  physics?.dispose();
  physics = undefined;
});

/** Tronco di piramide con retro piano su z=0, come gli hull delle prese generati dal backend. */
function frustum(baseRadius: number, topRadius: number, height: number, sides: number): RAPIER.ColliderDesc {
  const points: number[] = [];
  for (let side = 0; side < sides; side += 1) {
    const angle = (side + 0.5) / sides * Math.PI * 2;
    points.push(Math.cos(angle) * baseRadius, Math.sin(angle) * baseRadius, 0);
    points.push(Math.cos(angle) * topRadius, Math.sin(angle) * topRadius, height);
  }
  return RAPIER.ColliderDesc.convexHull(new Float32Array(points))!;
}

/** Ruota il pannello di prova insieme alle prese, lasciando i retro complanari. */
async function createWorld(rotation: Quaternion): Promise<PhysicsWorld> {
  const vertices = PANEL.vertices.slice();
  for (let index = 0; index < vertices.length; index += 3) {
    new Vector3().fromArray(vertices, index).applyQuaternion(rotation).toArray(vertices, index);
  }
  return PhysicsWorld.create({ vertices, indices: PANEL.indices.slice() });
}

describe.each(ORIENTATIONS)('prese con retro complanare su $name', ({ rotation }) => {
  /** Colloca una presa sul pannello alla coordinata locale indicata. */
  function place(descriptor: RAPIER.ColliderDesc, x: number, y: number): KinematicPhysicsObject {
    return physics!.createKinematicObject(descriptor, new Vector3(x, y, 0).applyQuaternion(rotation), rotation);
  }

  it.each([0, 5e-9, 1e-7, 1e-4, 0.001, 0.01, 0.03])(
    'rifiuta il piede inglobato nella presa grande con contatti distanti %s m',
    async (offset) => {
      physics = await createWorld(rotation);
      const jug = place(frustum(0.065, 0.04, 0.05, 16), 0.3, 0.4);
      const foot = place(frustum(0.02, 0.012, 0.015, 12), 1.5, 1.5);
      const target = new Vector3(0.3 + offset, 0.4, 0).applyQuaternion(rotation);
      expect(physics.validatePose(foot, target, rotation)).toEqual({ valid: false, blocker: 'hold' });
      expect(physics.lastPoseDiagnostic).toMatchObject({ blocker: 'hold', uncertain: false, colliderHandle: jug.collider.handle });
      expect(physics.lastPoseDiagnostic!.penetrationMeters).toBeGreaterThan(0.01);
      // Anche la presa grande non puo essere portata sopra il piede gia montato.
      physics.setKinematicTransform(foot, target, rotation);
      physics.setKinematicTransform(jug, new Vector3(1.5, -1.5, 0).applyQuaternion(rotation), rotation);
      expect(physics.validatePose(jug, new Vector3(0.3, 0.4, 0).applyQuaternion(rotation), rotation).valid).toBe(false);
    },
  );

  it('rifiuta due prese identiche nella stessa posa', async () => {
    physics = await createWorld(rotation);
    place(frustum(0.065, 0.04, 0.05, 16), 0.3, 0.4);
    const twin = place(frustum(0.065, 0.04, 0.05, 16), -1, -1);
    expect(physics.validatePose(twin, new Vector3(0.3, 0.4, 0).applyQuaternion(rotation), rotation))
      .toEqual({ valid: false, blocker: 'hold' });
  });

  it.each([
    [0.0005, true], [0, true], [-0.0005, true], [-0.003, false],
  ])('con distanza laterale %s m fra i bordi la posa valida e %s', async (gap, valid) => {
    physics = await createWorld(rotation);
    // Basi quadrate di lato 10 cm affiancate: lati a contatto paralleli e retro complanari.
    place(frustum(0.05 * Math.SQRT2, 0.05 * Math.SQRT2, 0.03, 4), 0, 0);
    const neighbour = place(frustum(0.05 * Math.SQRT2, 0.05 * Math.SQRT2, 0.03, 4), 1, 1);
    const side = 0.1;
    const target = new Vector3(side + gap, 0, 0).applyQuaternion(rotation);
    expect(physics.validatePose(neighbour, target, rotation).valid).toBe(valid);
    expect(physics.lastPoseDiagnostic!.uncertain).toBe(false);
    const path = physics.maximumValidPoseFraction(
      neighbour, new Vector3(side + 0.2, 0, 0).applyQuaternion(rotation), rotation, target, rotation,
    );
    expect(path.unresolved).toBe(false);
    // Lo sweep si ferma al primo contatto: la frazione resta entro i 3 mm finali del percorso.
    expect(path.fraction).toBeGreaterThan(0.98);
    if (valid && gap > 0) expect(path.fraction).toBe(1);
    if (!valid) expect(path).toMatchObject({ blocker: 'hold' });
  });
});
