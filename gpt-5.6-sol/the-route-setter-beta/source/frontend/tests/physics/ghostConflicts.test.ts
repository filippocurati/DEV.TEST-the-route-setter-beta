import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { findGhostConflicts, type GhostHull, type PosedHull } from '../../src/physics/ghostConflicts';
import { PhysicsWorld, scaledConvexShape } from '../../src/physics/physicsWorld';

const PANEL = {
  vertices: new Float32Array([-2, -2, 0, 2, -2, 0, 2, 2, 0, -2, 2, 0]),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};
const ORIENTATIONS = [
  { name: 'pannello verticale', rotation: new Quaternion() },
  { name: 'pannello inclinato', rotation: new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 0.73) },
];

let physics: PhysicsWorld | undefined;

beforeAll(async () => { await RAPIER.init(); });
afterEach(() => {
  physics?.dispose();
  physics = undefined;
});

/** Vertici di un tronco di piramide con retro piano su z=0, come gli hull delle prese del backend. */
function frustum(baseRadius: number, topRadius: number, height: number, sides: number): number[] {
  const points: number[] = [];
  for (let side = 0; side < sides; side += 1) {
    const angle = (side + 0.5) / sides * Math.PI * 2;
    points.push(Math.cos(angle) * baseRadius, Math.sin(angle) * baseRadius, 0);
    points.push(Math.cos(angle) * topRadius, Math.sin(angle) * topRadius, height);
  }
  return points;
}

/** Raggio dell'hull intorno al pivot. */
function radius(vertices: readonly number[]): number {
  let result = 0;
  for (let index = 0; index < vertices.length; index += 3) result = Math.max(result, Math.hypot(vertices[index], vertices[index + 1], vertices[index + 2]));
  return result;
}

/** Hull in posa world sul pannello alla coordinata locale indicata. */
function posed(holdId: string, vertices: number[], rotation: Quaternion, x: number, y: number): PosedHull {
  const translation = new Vector3(x, y, 0).applyQuaternion(rotation);
  return {
    holdId,
    shape: scaledConvexShape(RAPIER, vertices, null),
    radius: radius(vertices),
    translation: { x: translation.x, y: translation.y, z: translation.z },
    rotation: { x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w },
  };
}

/** Ombra di una via di prova. */
function ghost(hull: PosedHull, routeId = 'r2'): GhostHull {
  return { ...hull, routeId, routeName: `Via ${routeId}` };
}

/** Mondo con il pannello ruotato, per confrontare l'esito con validatePose. */
async function createWorld(rotation: Quaternion): Promise<PhysicsWorld> {
  const vertices = PANEL.vertices.slice();
  for (let index = 0; index < vertices.length; index += 3) {
    new Vector3().fromArray(vertices, index).applyQuaternion(rotation).toArray(vertices, index);
  }
  return PhysicsWorld.create({ vertices, indices: PANEL.indices.slice() });
}

describe.each(ORIENTATIONS)('conflitti presa-ombra su $name', ({ rotation }) => {
  const JUG = frustum(0.065, 0.04, 0.05, 16);
  const FOOT = frustum(0.02, 0.012, 0.015, 12);
  const SQUARE = frustum(0.05 * Math.SQRT2, 0.05 * Math.SQRT2, 0.03, 4);

  it.each([0, 5e-9, 1e-7, 1e-4, 0.001, 0.01, 0.03])(
    'rileva il piede inglobato nell ombra della presa grande con contatti distanti %s m (caso degenere complanare)',
    async (offset) => {
      const conflicts = findGhostConflicts([posed('Hold2', FOOT, rotation, 0.3 + offset, 0.4)], [ghost(posed('Hold1', JUG, rotation, 0.3, 0.4))]);
      expect(conflicts).toEqual([{ holdId: 'Hold2', ghostRouteId: 'r2', ghostRouteName: 'Via r2', ghostHoldId: 'Hold1' }]);
      // Anche invertendo i ruoli il conflitto resta.
      expect(findGhostConflicts([posed('Hold1', JUG, rotation, 0.3, 0.4)], [ghost(posed('Hold2', FOOT, rotation, 0.3 + offset, 0.4))])).toHaveLength(1);
    },
  );

  it.each([
    [0.5, false], [0.0005, false], [0, false], [-0.0005, false], [-0.003, true], [-0.03, true],
  ])('con distanza laterale %s m fra i bordi il conflitto e %s, come per validatePose', async (gap, expected) => {
    const side = 0.1;
    const conflicts = findGhostConflicts([posed('Hold2', SQUARE, rotation, side + gap, 0)], [ghost(posed('Hold1', SQUARE, rotation, 0, 0))]);
    expect(conflicts.length > 0).toBe(expected);
    // Stessa decisione di validatePose fra due prese reali nel mondo, con le stesse forme.
    physics = await createWorld(rotation);
    const placed = physics.createKinematicObject(RAPIER.ColliderDesc.convexHull(new Float32Array(SQUARE))!, new Vector3(0, 0, 0), rotation);
    const moving = physics.createKinematicObject(RAPIER.ColliderDesc.convexHull(new Float32Array(SQUARE))!, new Vector3(1, 1, 1), rotation);
    expect(placed.collider.isValid()).toBe(true);
    const target = new Vector3(side + gap, 0, 0).applyQuaternion(rotation);
    expect(physics.validatePose(moving, target, rotation).valid).toBe(!expected);
  });

  it('ignora hull separati anche oltre la broad phase e ordina i conflitti in modo deterministico', () => {
    const holds = [posed('Hold3', JUG, rotation, 1, 1), posed('Hold1', JUG, rotation, 0, 0)];
    const ghosts = [
      ghost(posed('Hold5', JUG, rotation, 0.01, 0), 'r3'),
      ghost(posed('Hold4', JUG, rotation, 0, 0.01), 'r2'),
      ghost(posed('Hold6', JUG, rotation, -1.5, -1.5), 'r2'),
    ];
    expect(findGhostConflicts(holds, ghosts).map((conflict) => [conflict.holdId, conflict.ghostRouteId, conflict.ghostHoldId]))
      .toEqual([['Hold1', 'r2', 'Hold4'], ['Hold1', 'r3', 'Hold5']]);
    expect(findGhostConflicts([], ghosts)).toEqual([]);
    expect(findGhostConflicts(holds, [])).toEqual([]);
  });

  it('considera una presa sganciata sospesa davanti al pannello', () => {
    const floating = (x: number, z: number): PosedHull => {
      const hull = posed('Hold1', JUG, rotation, x, 0);
      const translation = new Vector3(x, 0, z).applyQuaternion(rotation);
      return { ...hull, translation: { x: translation.x, y: translation.y, z: translation.z } };
    };
    expect(findGhostConflicts([floating(0, 0.6)], [ghost(floating(0.02, 0.6))])).toHaveLength(1);
    expect(findGhostConflicts([floating(0, 0.6)], [ghost(posed('Hold9', JUG, rotation, 0, 0))])).toHaveLength(0);
  });
});
