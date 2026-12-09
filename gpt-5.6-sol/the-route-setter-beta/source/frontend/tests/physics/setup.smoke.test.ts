import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PhysicsWorld } from '../../src/physics/physicsWorld';

describe('suite fisica headless', () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it('inizializza mondo, parete statica e controller senza gravita', async () => {
    const physics = await PhysicsWorld.create(createPlaneTriMesh());

    expect(physics.world.gravity).toEqual({ x: 0, y: 0, z: 0 });
    expect(physics.wallBody.isFixed()).toBe(true);
    expect(physics.wallCollider.isValid()).toBe(true);
    expect(physics.characterController.slideEnabled()).toBe(true);
    expect(physics.characterController.autostepEnabled()).toBe(false);
    expect(physics.characterController.snapToGroundEnabled()).toBe(false);

    physics.dispose();
  });

  it('crea corpi cinematici con CCD, attrito e rimbalzo nulli', async () => {
    const physics = await PhysicsWorld.create(createPlaneTriMesh());
    const object = physics.createKinematicObject(
      RAPIER.ColliderDesc.cuboid(0.1, 0.1, 0.1),
      new Vector3(0, 0, 1),
      new Quaternion(),
    );

    expect(object.body.isKinematic()).toBe(true);
    expect(object.body.isCcdEnabled()).toBe(true);
    expect(object.collider.friction()).toBe(0);
    expect(object.collider.restitution()).toBe(0);

    physics.dispose();
  });

  it('sincronizza la trasformazione fisica verso la mesh', async () => {
    const physics = await PhysicsWorld.create(createPlaneTriMesh());
    const object = physics.createKinematicObject(
      RAPIER.ColliderDesc.ball(0.1),
      new Vector3(0, 0, 1),
      new Quaternion(),
    );
    const rendered = new Vector3(0, 0, 0);
    const mesh = {
      position: { set: vi.fn((x: number, y: number, z: number) => rendered.set(x, y, z)) },
      quaternion: { set: vi.fn() },
      updateMatrix: vi.fn(),
    };
    physics.bindRenderingObject(object.body, mesh as never);
    object.body.setNextKinematicTranslation({ x: 0.25, y: -0.5, z: 0.75 });

    physics.step();

    expect(rendered.x).toBeCloseTo(0.25);
    expect(rendered.y).toBeCloseTo(-0.5);
    expect(rendered.z).toBeCloseTo(0.75);
    expect(mesh.updateMatrix).toHaveBeenCalledOnce();
    physics.dispose();
  });

  it('restituisce punto e normale del contatto parete', async () => {
    const physics = await PhysicsWorld.create(createPlaneTriMesh());

    const contact = physics.castRayToWall({ x: 0, y: 0, z: 0.04 }, { x: 0, y: 0, z: -1 }, 1);

    expect(contact?.distance).toBeCloseTo(0.04);
    expect(contact?.point.z).toBeCloseTo(0);
    expect(Math.abs(contact?.normal.z ?? 0)).toBeCloseTo(1);
    physics.dispose();
  });

  it('mantiene il feature id coerente con il triangolo del TriMesh', async () => {
    const physics = await PhysicsWorld.create(createPlaneTriMesh());

    const first = physics.castRayToWall({ x: 1, y: -1, z: 1 }, { x: 0, y: 0, z: -1 }, 2);
    const second = physics.castRayToWall({ x: -1, y: 1, z: 1 }, { x: 0, y: 0, z: -1 }, 2);

    expect(first?.featureId).toBe(0);
    expect(second?.featureId).toBe(1);
    physics.dispose();
  });

  it('rende nuovamente disponibile una posa quando la hold che la occupa viene rimossa', async () => {
    const physics = await PhysicsWorld.create(createPlaneTriMesh());
    const moving = physics.createKinematicObject(
      RAPIER.ColliderDesc.ball(0.1),
      new Vector3(-0.5, 0, 0.2),
      new Quaternion(),
    );
    const blocker = physics.createKinematicObject(
      RAPIER.ColliderDesc.ball(0.1),
      new Vector3(0.5, 0, 0.2),
      new Quaternion(),
    );
    const target = { x: 0.5, y: 0, z: 0.2 };

    expect(physics.validatePose(moving, target, new Quaternion())).toEqual({ valid: false, blocker: 'hold' });
    physics.removeKinematicObject(blocker);
    expect(physics.validatePose(moving, target, new Quaternion())).toEqual({ valid: true, blocker: null });
    physics.dispose();
  });

  it('ripete deterministicamente lo stesso scenario di collisione fisica', async () => {
    const outcomes: string[] = [];
    for (let iteration = 0; iteration < 10; iteration += 1) {
      const physics = await PhysicsWorld.create(createPlaneTriMesh());
      const moving = physics.createKinematicObject(
        RAPIER.ColliderDesc.ball(0.1),
        new Vector3(0, 0, 0.2),
        new Quaternion(),
      );
      physics.createKinematicObject(
        RAPIER.ColliderDesc.ball(0.1),
        new Vector3(0.15, 0, 0.2),
        new Quaternion(),
      );
      const blocked = physics.validatePose(moving, { x: 0.15, y: 0, z: 0.2 }, new Quaternion());
      const free = physics.validatePose(moving, { x: -0.5, y: 0, z: 0.2 }, new Quaternion());
      outcomes.push(JSON.stringify({ blocked, free }));
      physics.dispose();
    }

    expect(new Set(outcomes)).toEqual(new Set([JSON.stringify({
      blocked: { valid: false, blocker: 'hold' },
      free: { valid: true, blocker: null },
    })]));
  });

  it('valida le pose 9UX contro parete e altre hold', async () => {
    const physics = await PhysicsWorld.create(createPlaneTriMesh());
    const moving = physics.createKinematicObject(
      RAPIER.ColliderDesc.ball(0.1),
      new Vector3(0, 0, 1),
      new Quaternion(),
    );
    physics.createKinematicObject(
      RAPIER.ColliderDesc.ball(0.1),
      new Vector3(0.5, 0, 0.2),
      new Quaternion(),
    );

    expect(physics.validatePose(moving, { x: 0, y: 0, z: 0.05 }, new Quaternion())).toEqual({
      valid: false,
      blocker: 'wall',
    });
    expect(physics.validatePose(moving, { x: 0.5, y: 0, z: 0.2 }, new Quaternion())).toEqual({
      valid: false,
      blocker: 'hold',
    });
    expect(physics.validatePose(moving, { x: -0.5, y: 0, z: 0.2 }, new Quaternion())).toEqual({
      valid: true,
      blocker: null,
    });
    physics.dispose();
  });

  it('non effettua chiamate di rete durante movimento e step', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const physics = await PhysicsWorld.create(createPlaneTriMesh());
    const object = physics.createKinematicObject(
      RAPIER.ColliderDesc.ball(0.1),
      new Vector3(0, 0, 1),
      new Quaternion(),
    );

    for (let index = 0; index < 20; index += 1) {
      const current = object.body.translation();
      const next = { x: current.x + 0.01, y: current.y, z: current.z };
      expect(physics.maximumValidPoseFraction(object, current, object.body.rotation(), next, object.body.rotation()).fraction).toBe(1);
      physics.setKinematicTransform(object, next, object.body.rotation());
      physics.step();
    }

    expect(fetchSpy).not.toHaveBeenCalled();
    physics.dispose();
    fetchSpy.mockRestore();
  });

  it('rifiuta TriMesh malformati prima della creazione WASM', async () => {
    await expect(PhysicsWorld.create({
      vertices: new Float32Array([0, 0, 0]),
      indices: new Uint32Array([0, 1, 2]),
    })).rejects.toThrow('Il TriMesh deve contenere vertici XYZ validi.');

    await expect(PhysicsWorld.create({
      vertices: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: new Uint32Array([0, 1, 4]),
    })).rejects.toThrow('Il TriMesh contiene indici fuori intervallo.');
  });

  it('rende idempotente il rilascio e blocca operazioni successive', async () => {
    const physics = await PhysicsWorld.create(createPlaneTriMesh());

    physics.dispose();
    physics.dispose();

    expect(() => physics.step()).toThrow('Il mondo fisico e gia stato rilasciato.');
  });
});

/** Crea un quadrato TriMesh sul piano Z=0, sufficiente per i test headless. */
function createPlaneTriMesh() {
  return {
    vertices: new Float32Array([
      -2, -2, 0,
      2, -2, 0,
      2, 2, 0,
      -2, 2, 0,
    ]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  };
}
