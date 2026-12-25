import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Box3, BoxGeometry, EventDispatcher, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3 } from 'three';
import { createWallScene, type WallSceneController } from '../../src/scene/wallScene';
import { loadHoldModel, type HoldModelResource } from '../../src/holds/holdResources';
import { loadWall } from '../../src/scene/wallLoader';
import { PhysicsWorld } from '../../src/physics/physicsWorld';
import { DEFAULT_PHYSICS_CONFIG } from '../../src/config/physicsConfig';
import { fetchHoldCollider, type HoldColliderDocument, type HoldManifest } from '../../src/api/holdApi';
import type { GhostRoute, HoldPlacement, RouteSceneState } from '../../src/routes/routeTypes';
import { AppError } from '../../src/errors/AppError';

const mocks = vi.hoisted(() => ({ renderers: [] as any[], controls: [] as any[] }));

/** DOM minimo della viewport, come nelle regressioni CON04. */
class ElementStub extends EventTarget {
  clientWidth = 800;
  clientHeight = 600;
  dataset: Record<string, string> = {};
  children: ElementStub[] = [];
  parent: ElementStub | null = null;
  textContent = '';
  captured = new Set<number>();
  /** Registra il figlio nella viewport simulata. */
  append(child: ElementStub): void { this.children.push(child); child.parent = this; }
  /** Scollega il canvas simulato. */
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); }
  /** Restituisce le dimensioni CSS correnti. */
  getBoundingClientRect() { return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight }; }
  /** Cattura il puntatore della gesture. */
  setPointerCapture(id: number): void { this.captured.add(id); }
  /** Verifica la cattura corrente. */
  hasPointerCapture(id: number): boolean { return this.captured.has(id); }
  /** Rilascia la cattura del puntatore. */
  releasePointerCapture(id: number): void { this.captured.delete(id); }
  /** Consegna un JPEG minimo al callback di esportazione. */
  toBlob(callback: BlobCallback, type?: string): void { callback(new Blob(['jpeg'], { type: type ?? 'image/jpeg' })); }
}

vi.mock('three', async importOriginal => {
  const actual = await importOriginal<typeof import('three')>();
  return {
    ...actual,
    WebGLRenderer: class {
      domElement = new ElementStub();
      shadowMap = { enabled: false, type: 1 };
      info = { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } };
      getContext = vi.fn(() => ({ getExtension: () => null, getParameter: () => 'test' }));
      /** Fotografa la visibilita dei gruppi speciali al momento del rendering. */
      render = vi.fn((scene: Scene) => {
        // Come il renderer reale: aggiorna le matrici world prima del disegno.
        scene.updateMatrixWorld();
        this.visibility.push({
          ghosts: scene.getObjectByName('RouteGhostGroup')?.visible ?? null,
          previews: scene.getObjectByName('HoldPreviewGroup')?.visible ?? null,
        });
        this.revisionVisibility.push(scene.getObjectByName('RevisionComparisonGroup')?.visible ?? null);
        // Materiali delle prese della via effettivamente disegnati (evidenziazioni comprese).
        const materials: Record<string, unknown> = {};
        scene.traverse((object: any) => {
          if (object.isMesh && typeof object.userData.holdModelId === 'string') materials[object.userData.holdModelId] = object.material;
        });
        this.holdMaterials.push(materials);
      });
      visibility: Array<{ ghosts: boolean | null; previews: boolean | null }> = [];
      holdMaterials: Array<Record<string, unknown>> = [];
      revisionVisibility: Array<boolean | null> = [];
      dispose = vi.fn();
      forceContextLoss = vi.fn();
      setPixelRatio = vi.fn();
      setSize = vi.fn();
      /** Traccia ogni renderer creato dal codice applicativo. */
      constructor() { mocks.renderers.push(this); }
    },
  };
});
vi.mock('three/examples/jsm/controls/OrbitControls.js', () => ({
  OrbitControls: class extends EventDispatcher<any> {
    target = new Vector3();
    enabled = true;
    dispose = vi.fn();
    /** Conserva la camera per simulare l'orbita. */
    constructor(readonly camera: PerspectiveCamera) { super(); mocks.controls.push(this); }
    /** Aggiorna le matrici come i controlli reali. */
    update(): void { this.camera.updateMatrixWorld(true); }
  },
}));
vi.mock('../../src/scene/wallLoader', () => ({ loadWall: vi.fn() }));
vi.mock('../../src/holds/holdResources', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/holds/holdResources')>(), loadHoldModel: vi.fn(),
}));
vi.mock('../../src/api/holdApi', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/api/holdApi')>(), fetchHoldCollider: vi.fn(),
}));

/** Cubo 20x20x10 cm con retro sul piano locale z=0, coerente con il modello grafico. */
const CUBE: HoldColliderDocument = {
  sourceHash: `sha256:${'a'.repeat(64)}`,
  vertices: [-.1, -.1, 0, .1, -.1, 0, .1, .1, 0, -.1, .1, 0, -.1, -.1, .1, .1, -.1, .1, .1, .1, .1, -.1, .1, .1],
  indices: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7],
};
/** Collider di 1 mm: rifiutato dal controllo di plausibilita dell'asset. */
const TINY: HoldColliderDocument = { ...CUBE, vertices: CUBE.vertices.map(value => value / 200) };

/** Manifest di prova con collider pronto. */
function manifest(id: string, colliderUrl = '/collider'): HoldManifest {
  return { id, modelUrl: `/${id}.glb`, colliderUrl, colliderStatus: 'Ready', previewUrl: null, optionalAssetUrls: [] };
}

const HOLDS = ['Hold1', 'Hold2', 'Hold3', 'Hold9'].map(id => manifest(id));
let controllers: WallSceneController[];
let models: HoldModelResource[];
let frames: Map<number, FrameRequestCallback>;

/** Crea un modello piccolo con la base nel piano locale Z=0 e conta i rilasci. */
function model(definition: HoldManifest): HoldModelResource {
  const template = new Group();
  template.add(new Mesh(new BoxGeometry(.2, .2, .1).translate(0, 0, .05), new MeshStandardMaterial({ color: 0x3366ff })));
  const resource = { definition, template, sourceFingerprint: CUBE.sourceHash, createInstance: vi.fn(() => template.clone(true)), dispose: vi.fn() };
  models.push(resource);
  return resource;
}

/** Crea una scena con fisica reale e rendering simulato. */
async function wallScene() {
  const first = mocks.renderers.length;
  const container = new ElementStub();
  const controller = await createWallScene(container as unknown as HTMLElement, new ElementStub() as unknown as HTMLElement, DEFAULT_PHYSICS_CONFIG);
  controllers.push(controller);
  return { controller, renderer: mocks.renderers[first], controls: mocks.controls[mocks.controls.length - 1] };
}

/** Consuma i RAF accodati, come un frame del browser. */
function frame(): void {
  const pending = [...frames.values()];
  frames.clear();
  pending.forEach(callback => callback(0));
}

/** Invia un evento puntatore con coordinate CSS locali. */
function pointer(canvas: ElementStub, type: string, point: { x: number; y: number }): void {
  canvas.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
    pointerId: 1, pointerType: 'mouse', button: 0, clientX: point.x, clientY: point.y,
  }));
}

/** Converte coordinate NDC della diagnostica in pixel della viewport 800x600. */
function screen([x, y]: readonly number[]) {
  return { x: (x + 1) * 400, y: (1 - y) * 300 };
}

/** Diagnostica corrente della scena. */
function debug() {
  return window.__ROUTE_SETTER_SCENE__!;
}

/** Presa agganciata sul pannello z=0 con orientamento canonico (normale +Z, twist nullo). */
function attachedAt(holdId: string, x: number, y: number): HoldPlacement {
  return {
    holdId, physicalState: 'attached', position: [x, y, 0], rotation: [0, 0, 0, 1],
    attachmentNormal: [0, 0, 1], contactPoint: [x, y, 0], contactFeatureId: 0, twistRadians: 0,
  };
}

/** Ombra di una via con le prese indicate. */
function ghostRoute(routeId: string, holds: HoldPlacement[]): GhostRoute {
  return { routeId, routeName: `Via ${routeId}`, holds };
}

/** Consuma i frame pendenti e restituisce la scena passata all'ultimo rendering interattivo. */
function sceneOf(renderer: { render: { mock: { calls: unknown[][] } } }): Scene {
  frame();
  return renderer.render.mock.calls.at(-1)![0] as Scene;
}

/** Prima mesh sotto l'oggetto che soddisfa il predicato. */
function findMesh(root: Scene, predicate: (object: Mesh) => boolean): Mesh {
  let found: Mesh | undefined;
  root.traverse((object) => { if (!found && object instanceof Mesh && predicate(object)) found = object; });
  return found!;
}

/** Mesh della presa della via indicata. */
function holdMesh(scene: Scene, id: string): Mesh {
  return findMesh(scene, (mesh) => mesh.userData.holdModelId === id);
}

/** Mesh dell'ombra con chiave `routeId/holdId`. */
function ghostMesh(scene: Scene, key: string): Mesh {
  return findMesh(scene.getObjectByName(`ghost:${key}`) as unknown as Scene, () => true);
}

/** Materiale del modello catalogo (condiviso dalle istanze) della presa indicata. */
function originalMaterial(id: string): MeshStandardMaterial {
  return (models.find((resource) => resource.definition.id === id)!.template.children[0] as Mesh).material as MeshStandardMaterial;
}

/** Aspetto leggibile della presa: originale, selezione (bagliore arancio) e/o conflitto (colore virato al rosso). */
function lookOf(scene: Scene, id: string) {
  const material = holdMesh(scene, id).material as MeshStandardMaterial;
  return {
    original: material === originalMaterial(id),
    selectedGlow: material.emissive.getHex() === 0xe6a25c,
    conflictGlow: material.emissive.getHex() === 0xff2a1a,
    // Conflitto: presa traslucida (si vede l ombra che compenetra) e virata al rosso dal blu del modello (0x3366ff).
    conflictTint: material.transparent && material.opacity <= 0.5 && !material.depthWrite && material.color.r > material.color.b,
  };
}

/** Confronta due stati serializzati con tolleranza float32. */
function expectStateClose(actual: RouteSceneState, expected: RouteSceneState): void {
  expect(actual.holds.map(hold => [hold.holdId, hold.physicalState, hold.contactFeatureId]))
    .toEqual(expected.holds.map(hold => [hold.holdId, hold.physicalState, hold.contactFeatureId]));
  actual.holds.forEach((hold, index) => {
    const other = expected.holds[index];
    for (const key of ['position', 'rotation', 'attachmentNormal', 'contactPoint'] as const) {
      if (other[key] === null) { expect(hold[key]).toBeNull(); continue; }
      hold[key]!.forEach((value, component) => expect(value).toBeCloseTo(other[key]![component], 6));
    }
    expect(hold.twistRadians).toBeCloseTo(other.twistRadians, 9);
  });
  expected.camera!.position.forEach((value, index) => expect(actual.camera!.position[index]).toBeCloseTo(value, 9));
  expected.camera!.target.forEach((value, index) => expect(actual.camera!.target[index]).toBeCloseTo(value, 9));
}

beforeAll(async () => { const { default: rapier } = await import('@dimforge/rapier3d-compat'); await rapier.init(); });
beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(loadWall).mockReset();
  vi.mocked(loadHoldModel).mockReset();
  vi.mocked(fetchHoldCollider).mockReset();
  models = [];
  controllers = [];
  frames = new Map();
  mocks.renderers.length = 0;
  mocks.controls.length = 0;
  let nextFrame = 0;
  vi.stubGlobal('window', { devicePixelRatio: 1, location: { search: '' } });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++nextFrame, callback); return nextFrame; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); });
  vi.mocked(loadWall).mockImplementation(async () => {
    const object = new Group();
    object.add(new Mesh(new PlaneGeometry(20, 20), new MeshStandardMaterial()));
    object.updateMatrixWorld(true);
    return { object, bounds: new Box3().setFromObject(object), center: new Vector3(), size: new Vector3(20, 20, 0), triMesh: {
      vertices: new Float32Array([-10, -10, 0, 10, -10, 0, 10, 10, 0, -10, 10, 0]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    } };
  });
  vi.mocked(loadHoldModel).mockImplementation(async definition => model(definition));
  vi.mocked(fetchHoldCollider).mockImplementation(async url => (url === '/tiny' ? TINY : CUBE));
});
afterEach(() => {
  controllers.forEach(controller => controller.dispose());
  vi.unstubAllGlobals();
});

describe('exportState e restoreState', () => {
  it('ricrea identiche prese agganciate e sganciate e lascia funzionare le interazioni', async () => {
    const source = await wallScene();
    await source.controller.addHold(HOLDS[0]);
    source.controller.beginAttachTargeting();
    expect(source.controller.commitAttachTarget({ x: 400, y: 300 }).status).toBe('applied');
    source.controller.beginRotating();
    expect(source.controller.rotateSelected('clockwise', 3).status).toBe('applied');
    await source.controller.addHold(HOLDS[1]);
    const saved = source.controller.exportState();
    const savedStates = structuredClone(debug().holdStates);
    expect(saved.holds.map(hold => [hold.holdId, hold.physicalState])).toEqual([['Hold1', 'attached'], ['Hold2', 'detached']]);
    expect(saved.holds[0].twistRadians).toBeCloseTo(-3 * Math.PI / 180, 9);
    expect(saved.holds[1]).toMatchObject({ attachmentNormal: null, contactPoint: null, contactFeatureId: null, twistRadians: 0 });
    source.controller.dispose();

    const { controller, renderer } = await wallScene();
    const result = await controller.restoreState(JSON.parse(JSON.stringify(saved)), HOLDS);
    expect(result).toEqual({ restored: ['Hold1', 'Hold2'], skipped: [] });
    expectStateClose(controller.exportState(), saved);
    expect(controller.changeCount()).toBe(0);
    expect(controller.selectedHoldId()).toBeNull();
    for (const id of ['Hold1', 'Hold2']) {
      const restored = debug().holdStates[id];
      const original = savedStates[id];
      expect(restored.physicalState).toBe(original.physicalState);
      expect(restored.twistRadians).toBeCloseTo(original.twistRadians, 9);
      restored.localNormal.forEach((value, index) => expect(value).toBeCloseTo(original.localNormal[index], 6));
    }
    expect(debug().rigidBodyCount).toBe(3);

    // La presa sganciata ripristinata (davanti alla camera) si seleziona e si aggancia altrove.
    pointer(renderer.domElement, 'click', screen(debug().holdScreenPositions.Hold2));
    expect(controller.selectedHoldId()).toBe('Hold2');
    expect(controller.beginAttachTargeting().status).toBe('applied');
    expect(controller.commitAttachTarget({ x: 600, y: 300 }).status).toBe('applied');
    frame();
    // La presa agganciata ripristinata si seleziona, si sposta, si ruota e si sgancia.
    pointer(renderer.domElement, 'click', screen(debug().holdScreenPositions.Hold1));
    expect(controller.selectedHoldId()).toBe('Hold1');
    expect(controller.beginMoving().status).toBe('applied');
    expect(controller.moveSelected('right').status).toBe('applied');
    expect(controller.beginRotating().status).toBe('applied');
    expect(controller.rotateSelected('counterclockwise').status).toBe('applied');
    expect(controller.detachSelected().status).toBe('applied');
    expect(controller.changeCount()).toBe(4);
  });

  it('applica la camera salvata e rifiuta il ripristino su una scena con prese', async () => {
    const { controller } = await wallScene();
    const camera = { position: [1, 2, 6] as const, target: [1, 2, 0] as const };
    await controller.restoreState({ camera, holds: [attachedAt('Hold1', 0, 0)] }, HOLDS);
    expect(debug().cameraPosition).toEqual([1, 2, 6]);
    expect(debug().controlsTarget).toEqual([1, 2, 0]);
    expect(controller.exportState().camera).toEqual(camera);
    await expect(controller.restoreState({ camera: null, holds: [] }, HOLDS)).rejects.toThrow('scena senza prese');
    expect(controller.exportState().holds).toHaveLength(1);
  });

  it('salta prese assenti, non pronte, duplicate, non valide o con asset non conforme senza bloccare le altre', async () => {
    const { controller } = await wallScene();
    const pending: HoldManifest = { ...manifest('Hold4'), colliderStatus: 'Pending' };
    const invalid = { ...attachedAt('Hold2', 0.5, 0), position: [Number.NaN, 0, 0] } as unknown as HoldPlacement;
    const detachedWithoutContact = attachedAt('Hold3', 0, 0.5);
    const result = await controller.restoreState({
      camera: null,
      holds: [
        attachedAt('Hold1', 0, 0),
        attachedAt('Hold8', 1, 0),
        attachedAt('Hold4', 2, 0),
        invalid,
        { ...detachedWithoutContact, contactPoint: null },
        attachedAt('Hold1', 3, 0),
        attachedAt('Hold7', 4, 0),
      ],
    }, [...HOLDS, pending, manifest('Hold7', '/tiny')]);
    expect(result).toEqual({ restored: ['Hold1'], skipped: ['Hold8', 'Hold4', 'Hold2', 'Hold3', 'Hold1', 'Hold7'] });
    expect(debug().holdInstanceIds).toEqual(['Hold1']);
    // Il modello dell'asset non conforme e rilasciato, quello ripristinato resta in uso.
    expect(models.find(resource => resource.definition.id === 'Hold7')!.dispose).toHaveBeenCalledOnce();
    expect(models.find(resource => resource.definition.id === 'Hold1')!.dispose).not.toHaveBeenCalled();
    expect(controller.changeCount()).toBe(0);
  });

  it('rilascia i modelli caricati se la scena viene chiusa durante il ripristino', async () => {
    const { controller } = await wallScene();
    let release!: () => void;
    vi.mocked(fetchHoldCollider).mockImplementationOnce(() => new Promise(resolve => { release = () => resolve(CUBE); }));
    const restoring = controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0)] }, HOLDS);
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    controller.dispose();
    release();
    await expect(restoring).rejects.toThrow('non e disponibile');
    expect(models[0].dispose).toHaveBeenCalledOnce();
  });
});

describe('changeCount', () => {
  it('aumenta solo sulle mutazioni confermate e notifica gli osservatori', async () => {
    const { controller } = await wallScene();
    const seen: number[] = [];
    controller.onChange(count => seen.push(count));
    await controller.addHold(HOLDS[0]);
    expect(controller.changeCount()).toBe(1);
    controller.beginAttachTargeting();
    expect(controller.commitAttachTarget({ x: 400, y: 300 }).status).toBe('applied');
    expect(controller.changeCount()).toBe(2);
    controller.beginMoving();
    expect(controller.moveSelected('up').status).toBe('applied');
    expect(controller.changeCount()).toBe(3);
    // Drag annullato o senza variazione: nessuna mutazione.
    controller.beginMoveDrag('right', { x: 400, y: 300 }, 1);
    controller.cancelTransformDrag();
    controller.beginMoveDrag('right', { x: 400, y: 300 }, 1);
    expect(controller.commitMoveDrag(1).status).toBe('cancelled');
    expect(controller.changeCount()).toBe(3);
    controller.beginMoveDrag('right', { x: 400, y: 300 }, 1);
    controller.updateMoveDrag({ x: 440, y: 300 }, 1);
    expect(controller.changeCount()).toBe(3);
    expect(controller.commitMoveDrag(1).status).toBe('committed');
    expect(controller.changeCount()).toBe(4);
    controller.beginRotating();
    controller.beginRotationDrag({ x: 450, y: 300 }, 1);
    controller.updateRotationDrag({ x: 400, y: 350 }, 1);
    expect(controller.commitRotationDrag(1).status).toBe('committed');
    expect(controller.changeCount()).toBe(5);
    expect(controller.rotateSelected('clockwise').status).toBe('applied');
    expect(controller.detachSelected().status).toBe('applied');
    expect(controller.removeHold('Hold1')).toBe(true);
    expect(controller.changeCount()).toBe(8);
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(debug().changeCount).toBe(8);
  });

  it('non conta il ripristino ne i comandi rifiutati in sola lettura', async () => {
    const { controller, renderer } = await wallScene();
    await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0)] }, HOLDS);
    expect(controller.changeCount()).toBe(0);
    pointer(renderer.domElement, 'click', screen(debug().holdScreenPositions.Hold1));
    expect(controller.selectedHoldId()).toBe('Hold1');
    controller.setReadOnly(true);
    expect(controller.selectedHoldId()).toBeNull();
    expect(debug().readOnly).toBe(true);
    pointer(renderer.domElement, 'click', screen(debug().holdScreenPositions.Hold1));
    expect(controller.selectedHoldId()).toBeNull();
    for (const outcome of [controller.beginMoving(), controller.beginRotating(), controller.detachSelected(),
      controller.beginAttachTargeting(), controller.moveSelected('up')]) {
      expect(outcome).toEqual({ status: 'not-available', message: 'La via e aperta in sola lettura.' });
    }
    expect(controller.removeHold('Hold1')).toBe(false);
    await expect(controller.addHold(HOLDS[1])).rejects.toThrow('sola lettura');
    expect(controller.changeCount()).toBe(0);
    expect(controller.exportState().holds).toHaveLength(1);
    controller.setReadOnly(false);
    pointer(renderer.domElement, 'click', screen(debug().holdScreenPositions.Hold1));
    expect(controller.selectedHoldId()).toBe('Hold1');
  });
});

describe('ombre delle altre vie', () => {
  it('non aggiunge corpi al mondo, non cambia validatePose e colora di rosso l ombra compenetrata', async () => {
    // Stesso scenario con e senza ombra sovrapposta al punto di aggancio.
    const outcomes: unknown[] = [];
    for (const withGhost of [false, true]) {
      const { controller } = await wallScene();
      await controller.addHold(HOLDS[0]);
      const counts = [debug().rigidBodyCount, debug().colliderCount];
      if (withGhost) {
        await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold9', 0, 0)])], HOLDS);
        expect([debug().rigidBodyCount, debug().colliderCount]).toEqual(counts);
        expect(debug().ghostCount).toBe(1);
      }
      const validate = vi.spyOn(PhysicsWorld.prototype, 'validatePose');
      controller.beginAttachTargeting();
      outcomes.push({
        status: controller.commitAttachTarget({ x: 400, y: 300 }).status,
        results: validate.mock.results.map(entry => entry.value),
        diagnostic: debug().lastPoseDiagnostic,
        position: debug().selectedHoldPosition,
      });
      validate.mockRestore();
      if (withGhost) {
        expect(controller.ghostConflicts()).toEqual([{ holdId: 'Hold1', ghostRouteId: 'r2', ghostRouteName: 'Via r2', ghostHoldId: 'Hold9' }]);
        expect(debug().ghostConflictObjectCount).toBe(1);
        // Le ombre in conflitto restano rosse anche se nascoste; i conflitti restano calcolati.
        expect(debug().ghostVisible).toBe(false);
      }
      controller.dispose();
    }
    expect(outcomes[1]).toEqual(outcomes[0]);
    expect((outcomes[0] as { status: string }).status).toBe('applied');
  });

  it.each([
    ['separate', 0.5, false],
    ['a contatto laterale', 0.2, false],
    ['compenetrate entro 1 mm', 0.1995, false],
    ['compenetrate di 3 mm', 0.197, true],
    ['quasi coincidenti con retro complanare', 0.0001, true],
  ])('rileva il conflitto con l ombra %s (x=%s): %s', async (_name, x, expected) => {
    const { controller } = await wallScene();
    await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0)] }, HOLDS);
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold1', x, 0)])], HOLDS);
    expect(controller.ghostConflicts().length > 0).toBe(expected);
    expect(debug().ghostConflictObjectCount).toBe(expected ? 1 : 0);
  });

  it('considera le prese sganciate, aggiorna i conflitti solo dopo i commit e notifica i cambi', async () => {
    const { controller } = await wallScene();
    await controller.addHold(HOLDS[0]);
    const spawn = debug().selectedHoldPosition!;
    const detached: HoldPlacement = {
      holdId: 'Hold9', physicalState: 'attached', position: [spawn[0] + 0.05, spawn[1], spawn[2]], rotation: [0, 0, 0, 1],
      attachmentNormal: [0, 0, 1], contactPoint: [spawn[0] + 0.05, spawn[1], spawn[2]], contactFeatureId: 0, twistRadians: 0,
    };
    const notifications: number[] = [];
    controller.onGhostConflictsChange(conflicts => notifications.push(conflicts.length));
    await controller.setGhostRoutes([ghostRoute('r2', [detached, attachedAt('Hold2', 0, 0)])], HOLDS);
    expect(controller.ghostConflicts().map(conflict => conflict.ghostHoldId)).toEqual(['Hold9']);
    controller.beginAttachTargeting();
    const hulls = vi.spyOn(PhysicsWorld.prototype, 'normalizedHoldShape');
    // Il targeting in pointermove non ricalcola i conflitti.
    controller.updateAttachTarget({ x: 400, y: 300 });
    controller.updateAttachTarget({ x: 410, y: 300 });
    expect(hulls).not.toHaveBeenCalled();
    expect(controller.commitAttachTarget({ x: 400, y: 300 }).status).toBe('applied');
    expect(hulls).toHaveBeenCalled();
    expect(controller.ghostConflicts().map(conflict => conflict.ghostHoldId)).toEqual(['Hold2']);
    controller.beginMoving();
    hulls.mockClear();
    controller.beginMoveDrag('right', { x: 400, y: 300 }, 1);
    controller.updateMoveDrag({ x: 460, y: 300 }, 1);
    expect(hulls).not.toHaveBeenCalled();
    controller.cancelTransformDrag();
    expect(hulls).not.toHaveBeenCalled();
    expect(notifications).toEqual([0, 1, 1]);
    expect(debug().ghostConflicts).toEqual(controller.ghostConflicts());
  });

  it('esclude le ombre da selezione, immagine guida e miniatura', async () => {
    const { controller, renderer } = await wallScene();
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold9', 0, 0)])], HOLDS);
    controller.setGhostVisibility(true);
    expect(debug().ghostVisible).toBe(true);
    pointer(renderer.domElement, 'click', screen(debug().ghostScreenPositions['r2/Hold9']));
    expect(controller.selectedHoldId()).toBeNull();
    await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 1, 1)] }, HOLDS);
    pointer(renderer.domElement, 'click', screen(debug().holdScreenPositions.Hold1));
    expect(controller.selectedHoldId()).toBe('Hold1');

    await controller.generateGuideImage();
    const guide = mocks.renderers[mocks.renderers.length - 1];
    expect(guide.visibility).toEqual([{ ghosts: false, previews: false }]);

    const blob = await controller.generateRoutePreview();
    const preview = mocks.renderers[mocks.renderers.length - 1];
    expect(blob).toBeInstanceOf(Blob);
    expect(preview.visibility).toEqual([{ ghosts: false, previews: false }]);
    expect(preview.setSize).toHaveBeenCalledWith(640, 480, false);
    expect(preview.dispose).toHaveBeenCalledOnce();
    expect(preview.forceContextLoss).toHaveBeenCalledOnce();
    // Vista frontale centrata sulla presa della via (bounding box del modello 20x20x10 cm).
    const camera = debug().lastRoutePreviewCamera!;
    expect(camera.target[0]).toBeCloseTo(1, 9);
    expect(camera.target[1]).toBeCloseTo(1, 9);
    expect(camera.position.slice(0, 2)).toEqual(camera.target.slice(0, 2));
    expect(camera.position[2]).toBeGreaterThan(0.1);
    // Lo stato interattivo e ripristinato: ombre visibili e selezione evidenziata.
    expect(debug().ghostVisible).toBe(true);
    expect(controller.selectedHoldId()).toBe('Hold1');
    expect(controller.interactionSnapshot().exporting).toBe(false);
  });

  it('disegna l ombra in conflitto sopra le prese e marca la presa della via solo a ombre visibili', async () => {
    const { controller, renderer } = await wallScene();
    await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0)] }, HOLDS);
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold9', 0.05, 0), attachedAt('Hold2', 2, 0)])], HOLDS);
    const scene = sceneOf(renderer);
    expect(controller.ghostConflicts().map((conflict) => conflict.ghostHoldId)).toEqual(['Hold9']);

    // L'ombra in conflitto e inghiottita dalla presa: niente depth test e disegno successivo alle prese.
    const red = ghostMesh(scene, 'r2/Hold9');
    const redMaterial = red.material as MeshStandardMaterial;
    expect(redMaterial).toMatchObject({ depthTest: false, depthWrite: false, transparent: true });
    expect(redMaterial.opacity).toBeGreaterThanOrEqual(0.5);
    expect(redMaterial.color.r).toBeGreaterThan(redMaterial.color.g * 4);
    expect(red.renderOrder).toBeGreaterThan(0);
    const grey = ghostMesh(scene, 'r2/Hold2');
    expect((grey.material as MeshStandardMaterial).depthTest).toBe(true);
    expect(grey.renderOrder).toBe(0);

    // Ombre nascoste: scena pulita, la presa resta con il suo aspetto originale.
    expect(lookOf(scene, 'Hold1').original).toBe(true);
    expect(debug().conflictHighlightedHoldIds).toEqual([]);
    controller.setGhostVisibility(true);
    expect(lookOf(scene, 'Hold1')).toEqual({ original: false, selectedGlow: false, conflictGlow: true, conflictTint: true });
    expect(debug().conflictHighlightedHoldIds).toEqual(['Hold1']);
    const marked = holdMesh(scene, 'Hold1').material as MeshStandardMaterial;
    const disposeMarked = vi.spyOn(marked, 'dispose');
    // Nessun nuovo materiale se l'aspetto non cambia; il modello catalogo non e alterato.
    controller.setGhostVisibility(true);
    expect(holdMesh(scene, 'Hold1').material).toBe(marked);
    expect(originalMaterial('Hold1').emissive.getHex()).toBe(0x000000);
    controller.setGhostVisibility(false);
    expect(lookOf(scene, 'Hold1').original).toBe(true);
    expect(disposeMarked).toHaveBeenCalledOnce();
    expect(debug().conflictHighlightedHoldIds).toEqual([]);
    // I conflitti restano calcolati e l'ombra resta rossa per quando verra mostrata.
    expect(controller.ghostConflicts()).toHaveLength(1);
    expect(red.material).toBe(redMaterial);
  });

  it('combina selezione e conflitto in ordini diversi e torna all aspetto originale rilasciando i cloni', async () => {
    const dispose = vi.spyOn(MeshStandardMaterial.prototype, 'dispose');
    const { controller, renderer } = await wallScene();
    const detached: HoldPlacement = {
      holdId: 'Hold1', physicalState: 'detached', position: [1, 1, 1], rotation: [0, 0, 0, 1],
      attachmentNormal: null, contactPoint: null, contactFeatureId: null, twistRadians: 0,
    };
    await controller.restoreState({ camera: null, holds: [detached] }, HOLDS);
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold9', 0, 0)])], HOLDS);
    controller.setGhostVisibility(true);
    const scene = sceneOf(renderer);
    const derived = new Set<unknown>();
    /** Aspetto corrente, ricordando ogni materiale derivato per verificarne il rilascio. */
    const look = () => {
      const material = holdMesh(scene, 'Hold1').material;
      if (material !== originalMaterial('Hold1')) derived.add(material);
      return lookOf(scene, 'Hold1');
    };
    expect(look().original).toBe(true);

    // Prima la selezione, poi il conflitto creato da una mutazione confermata (aggancio sopra l'ombra).
    pointer(renderer.domElement, 'click', screen(debug().holdScreenPositions.Hold1));
    expect(controller.selectedHoldId()).toBe('Hold1');
    expect(look()).toEqual({ original: false, selectedGlow: true, conflictGlow: false, conflictTint: false });
    controller.beginAttachTargeting();
    expect(controller.commitAttachTarget({ x: 400, y: 300 }).status).toBe('applied');
    expect(controller.ghostConflicts()).toHaveLength(1);
    expect(look()).toEqual({ original: false, selectedGlow: true, conflictGlow: false, conflictTint: true });
    expect(debug().conflictHighlightedHoldIds).toEqual(['Hold1']);

    // Deselezione: resta il solo segnale di conflitto; nascondere le ombre lo toglie, mostrarle lo riporta.
    controller.clearSelection();
    expect(look()).toEqual({ original: false, selectedGlow: false, conflictGlow: true, conflictTint: true });
    controller.setGhostVisibility(false);
    expect(look().original).toBe(true);
    controller.setGhostVisibility(true);
    expect(look().conflictGlow).toBe(true);

    // Prima il conflitto, poi la selezione; il conflitto cessa (sgancio) con la presa ancora selezionata.
    frame();
    pointer(renderer.domElement, 'click', screen(debug().holdScreenPositions.Hold1));
    expect(look()).toEqual({ original: false, selectedGlow: true, conflictGlow: false, conflictTint: true });
    expect(controller.detachSelected().status).toBe('applied');
    expect(controller.ghostConflicts()).toEqual([]);
    expect(look()).toEqual({ original: false, selectedGlow: true, conflictGlow: false, conflictTint: false });
    expect(debug().conflictHighlightedHoldIds).toEqual([]);
    controller.clearSelection();
    expect(look().original).toBe(true);

    // Ogni clone creato e stato rilasciato; il materiale del modello catalogo mai.
    const released = new Set<unknown>(dispose.mock.instances);
    expect(derived.size).toBeGreaterThanOrEqual(5);
    derived.forEach((material) => expect(released.has(material)).toBe(true));
    expect(released.has(originalMaterial('Hold1'))).toBe(false);
  });

  it('rilascia l evidenza alla rimozione e al ricaricamento delle ombre che elimina il conflitto', async () => {
    const { controller, renderer } = await wallScene();
    await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0), attachedAt('Hold2', 1, 1)] }, HOLDS);
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold9', 0.05, 0), attachedAt('Hold3', 1.05, 1)])], HOLDS);
    controller.setGhostVisibility(true);
    const scene = sceneOf(renderer);
    expect(debug().conflictHighlightedHoldIds).toEqual(['Hold1', 'Hold2']);
    const marked = holdMesh(scene, 'Hold2').material as MeshStandardMaterial;
    const disposeMarked = vi.spyOn(marked, 'dispose');
    expect(controller.removeHold('Hold2')).toBe(true);
    expect(disposeMarked).toHaveBeenCalledOnce();
    expect(debug().conflictHighlightedHoldIds).toEqual(['Hold1']);
    await controller.setGhostRoutes([ghostRoute('r3', [attachedAt('Hold3', 3, 3)])], HOLDS);
    expect(debug().conflictHighlightedHoldIds).toEqual([]);
    expect(lookOf(scene, 'Hold1').original).toBe(true);
  });

  it('non porta l evidenza di conflitto ne la selezione nell immagine guida e nella miniatura', async () => {
    const { controller, renderer } = await wallScene();
    await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0)] }, HOLDS);
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold9', 0.05, 0)])], HOLDS);
    controller.setGhostVisibility(true);
    const scene = sceneOf(renderer);
    pointer(renderer.domElement, 'click', screen(debug().holdScreenPositions.Hold1));
    expect(lookOf(scene, 'Hold1')).toMatchObject({ original: false, selectedGlow: true, conflictTint: true });

    await controller.generateGuideImage();
    expect(mocks.renderers.at(-1).holdMaterials).toEqual([{ Hold1: originalMaterial('Hold1') }]);
    await controller.generateRoutePreview();
    expect(mocks.renderers.at(-1).holdMaterials).toEqual([{ Hold1: originalMaterial('Hold1') }]);
    // Al termine l'aspetto interattivo e ripristinato.
    expect(lookOf(scene, 'Hold1')).toMatchObject({ original: false, selectedGlow: true, conflictTint: true });
    expect(debug().conflictHighlightedHoldIds).toEqual(['Hold1']);
  });

  it('risolve lo stesso id nel catalogo della via dell\'ombra', async () => {
    const { controller } = await wallScene();
    const own = { ...manifest('Hold1'), modelUrl: '/api/hold-sets/set-blu/holds/Hold1/model' };
    await controller.setGhostRoutes([
      ghostRoute('r2', [attachedAt('Hold1', 0, 0)]),
      { ...ghostRoute('r3', [attachedAt('Hold1', 3, 0)]), manifest: [own] },
      { ...ghostRoute('r4', [attachedAt('Hold1', 5, 0)]), manifest: [] },
    ], HOLDS);
    expect(models.map((resource) => resource.definition)).toEqual([HOLDS.find((item) => item.id === 'Hold1'), own]);
    expect(controller.ghostSkipped()).toEqual([{ routeId: 'r4', routeName: 'Via r4', holdId: 'Hold1' }]);
    controller.dispose();
  });

  it('salta le ombre non caricabili e rilascia i modelli sostituiti o alla chiusura', async () => {
    const { controller } = await wallScene();
    await controller.setGhostRoutes([
      ghostRoute('r2', [attachedAt('Hold1', 0, 0), attachedAt('Hold8', 1, 0), attachedAt('Hold4', 2, 0)]),
      ghostRoute('r3', [attachedAt('Hold1', 0, 1), attachedAt('Hold7', 3, 0)]),
    ], [...HOLDS, { ...manifest('Hold4'), colliderStatus: 'Failed' }, manifest('Hold7', '/tiny')]);
    expect(controller.ghostSkipped()).toEqual([
      { routeId: 'r2', routeName: 'Via r2', holdId: 'Hold8' },
      { routeId: 'r2', routeName: 'Via r2', holdId: 'Hold4' },
      { routeId: 'r3', routeName: 'Via r3', holdId: 'Hold7' },
    ]);
    expect(debug().ghostSkipped).toEqual(controller.ghostSkipped());
    expect(debug().ghostCount).toBe(2);
    expect(debug().ghostRouteIds).toEqual(['r2', 'r3']);
    const first = models.filter(resource => resource.definition.id === 'Hold1');
    expect(first).toHaveLength(2);
    expect(models.find(resource => resource.definition.id === 'Hold7')!.dispose).toHaveBeenCalledOnce();
    await controller.setGhostRoutes([ghostRoute('r4', [attachedAt('Hold2', 0, 0)])], HOLDS);
    first.forEach(resource => expect(resource.dispose).toHaveBeenCalledOnce());
    expect(controller.ghostSkipped()).toEqual([]);
    const second = models.find(resource => resource.definition.id === 'Hold2')!;
    expect(second.dispose).not.toHaveBeenCalled();
    controller.dispose();
    expect(second.dispose).toHaveBeenCalledOnce();
  });

  it('scarta un caricamento di ombre superato da una chiamata successiva', async () => {
    const { controller } = await wallScene();
    let release!: () => void;
    vi.mocked(fetchHoldCollider).mockImplementationOnce(() => new Promise(resolve => { release = () => resolve(CUBE); }));
    const stale = controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold1', 0, 0)])], HOLDS);
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    await controller.setGhostRoutes([ghostRoute('r3', [attachedAt('Hold2', 0, 0)])], [manifest('Hold2', '/collider2')]);
    release();
    await stale;
    expect(debug().ghostRouteIds).toEqual(['r3']);
    expect(models.find(resource => resource.definition.id === 'Hold1')!.dispose).toHaveBeenCalledOnce();
    frame();
  });
});

describe('confronto fra revisioni', () => {
  it('mostra le prese delle revisioni con il loro colore e attenua in grigio le prese della via', async () => {
    const { controller, renderer } = await wallScene();
    await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0), attachedAt('Hold2', 1, 1)] }, HOLDS);
    const skipped = await controller.setRevisionComparison([
      { revision: 2, color: 0x3b82f6, holds: [attachedAt('Hold3', 2, 2)] },
      { revision: 1, color: 0x22c55e, holds: [attachedAt('Hold9', 3, 3), attachedAt('Hold8', 4, 4)] },
    ], HOLDS);
    expect(skipped).toEqual([{ revision: 1, holdId: 'Hold8' }]);
    const overlayModels = models.filter((resource) => ['Hold3', 'Hold9'].includes(resource.definition.id));
    expect(overlayModels).toHaveLength(2);
    expect(debug().revisionComparisonActive).toBe(true);
    expect(debug().revisionOverlayHolds).toEqual([
      { revision: 2, holdId: 'Hold3', color: '#3b82f6' },
      { revision: 1, holdId: 'Hold9', color: '#22c55e' },
    ]);
    expect(debug().mutedHoldIds).toEqual(['Hold1', 'Hold2']);

    const scene = sceneOf(renderer);
    const overlay = findMesh(scene.getObjectByName('revision:2/Hold3') as unknown as Scene, () => true);
    expect((overlay.material as MeshStandardMaterial).color.getHex()).toBe(0x3b82f6);
    // Le copie delle revisioni non sono prese selezionabili e non entrano nella fisica.
    expect(overlay.userData.holdModelId).toBeUndefined();
    expect(overlay.userData.revisionOverlay).toBe(true);
    expect(debug().holdInstanceIds).toEqual(['Hold1', 'Hold2']);
    // Prese della via grigie e traslucide come le ombre, senza texture ne bagliori.
    const muted = holdMesh(scene, 'Hold1').material as MeshStandardMaterial;
    expect(muted.color.getHex()).toBe(0x9aa0a6);
    expect(muted).toMatchObject({ transparent: true, depthWrite: false, map: null });
    expect(muted.opacity).toBeLessThanOrEqual(0.35);
    expect(muted.emissive.getHex()).toBe(0x000000);
    expect(originalMaterial('Hold1').color.getHex()).toBe(0x3366ff);

    // Le ombre visibili non riportano l'evidenza di conflitto: prevale l'attenuazione.
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold9', 0.05, 0)])], HOLDS);
    controller.setGhostVisibility(true);
    expect(debug().conflictHighlightedHoldIds).toEqual([]);
    expect(debug().mutedHoldIds).toEqual(['Hold1', 'Hold2']);
    controller.setGhostVisibility(false);

    // Immagine guida e miniatura: niente revisioni a confronto e prese della via con l'aspetto originale.
    await controller.generateGuideImage();
    expect(mocks.renderers.at(-1).revisionVisibility).toEqual([false]);
    expect(mocks.renderers.at(-1).holdMaterials).toEqual([{ Hold1: originalMaterial('Hold1'), Hold2: originalMaterial('Hold2') }]);
    await controller.generateRoutePreview();
    expect(mocks.renderers.at(-1).revisionVisibility).toEqual([false]);
    expect(debug().mutedHoldIds).toEqual(['Hold1', 'Hold2']);
    renderer.revisionVisibility.length = 0;
    frame();
    controller.setGhostVisibility(false);
    frame();
    expect(renderer.revisionVisibility.at(-1)).toBe(true);

    // Chiusura: modelli e materiali rilasciati, prese della via di nuovo con il loro aspetto.
    const overlayMaterial = overlay.material as MeshStandardMaterial;
    const disposeMaterial = vi.spyOn(overlayMaterial, 'dispose');
    controller.clearRevisionComparison();
    overlayModels.forEach((resource) => expect(resource.dispose).toHaveBeenCalledOnce());
    expect(disposeMaterial).toHaveBeenCalledOnce();
    expect(scene.getObjectByName('revision:2/Hold3')).toBeUndefined();
    expect(debug().revisionComparisonActive).toBe(false);
    expect(debug().revisionOverlayHolds).toEqual([]);
    expect(debug().mutedHoldIds).toEqual([]);
    expect(lookOf(scene, 'Hold1').original).toBe(true);
  });

  it('mostra rosse a strisce le prese della via non presenti nella revisione e non colora di rosso le ombre', async () => {
    const { controller, renderer } = await wallScene();
    await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0), attachedAt('Hold2', 1, 1)] }, HOLDS);
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold9', 0.05, 0)])], HOLDS);
    const scene = sceneOf(renderer);
    const ghost = ghostMesh(scene, 'r2/Hold9');
    const ghostRed = ghost.material;
    expect(ghost.renderOrder).toBeGreaterThan(0);

    await controller.setRevisionComparison([{ revision: 1, color: 0x3b82f6, holds: [attachedAt('Hold3', 2, 2)] }], HOLDS, ['Hold2']);
    expect(debug().missingHoldIds).toEqual(['Hold2']);
    expect(debug().mutedHoldIds).toEqual(['Hold1']);
    const missing = holdMesh(scene, 'Hold2').material as MeshStandardMaterial;
    expect(missing.color.getHex()).toBe(0xe11d1d);
    expect(missing.map).toBeNull();
    // Trama a strisce diagonali innestata nello shader, con una chiave di programma dedicata.
    expect(missing.customProgramCacheKey()).toBe('missing-hold-stripes');
    const shader = { fragmentShader: 'void main() {\n#include <dithering_fragment>\n}' } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
    missing.onBeforeCompile(shader, undefined as never);
    expect(shader.fragmentShader).toContain('mod(gl_FragCoord.x + gl_FragCoord.y');
    // Il rosso e riservato alle prese non presenti: l'ombra in conflitto torna grigia durante il confronto.
    expect(ghost.material).not.toBe(ghostRed);
    expect(ghost.renderOrder).toBe(0);

    // Un'altra revisione sostituisce le prese mancanti; la chiusura ripristina ombra rossa e aspetto originale.
    await controller.setRevisionComparison([{ revision: 2, color: 0x22c55e, holds: [] }], HOLDS, ['Hold1']);
    expect(debug().missingHoldIds).toEqual(['Hold1']);
    expect(debug().mutedHoldIds).toEqual(['Hold2']);
    controller.clearRevisionComparison();
    expect(debug().missingHoldIds).toEqual([]);
    expect(lookOf(scene, 'Hold2').original).toBe(true);
    expect(ghost.material).toBe(ghostRed);
    expect(ghost.renderOrder).toBeGreaterThan(0);
  });

  it('scarta un caricamento superato dalla chiusura del confronto e rilascia le copie alla chiusura della scena', async () => {
    const { controller } = await wallScene();
    await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0)] }, HOLDS);
    let release!: () => void;
    vi.mocked(fetchHoldCollider).mockImplementationOnce(() => new Promise(resolve => { release = () => resolve(CUBE); }));
    // Collider con un URL non ancora in cache, cosi il caricamento resta in sospeso.
    const stale = controller.setRevisionComparison([{ revision: 1, color: 0x3b82f6, holds: [attachedAt('Hold2', 1, 1)] }], [manifest('Hold2', '/collider2')]);
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    controller.clearRevisionComparison();
    release();
    await expect(stale).resolves.toEqual([]);
    expect(debug().revisionComparisonActive).toBe(false);
    expect(debug().mutedHoldIds).toEqual([]);
    expect(models.find(resource => resource.definition.id === 'Hold2')!.dispose).toHaveBeenCalledOnce();

    await controller.setRevisionComparison([{ revision: 1, color: 0x3b82f6, holds: [attachedAt('Hold3', 1, 1)] }], HOLDS);
    const copy = models.find(resource => resource.definition.id === 'Hold3')!;
    expect(copy.dispose).not.toHaveBeenCalled();
    controller.dispose();
    expect(copy.dispose).toHaveBeenCalledOnce();
    frame();
  });
});

describe('comandi della via dopo un guasto irreversibile', () => {
  it('rifiuta i nuovi comandi senza mutare lo stato ne notificare', async () => {
    const reporter = vi.fn();
    const first = mocks.renderers.length;
    const controller = await createWallScene(new ElementStub() as unknown as HTMLElement, new ElementStub() as unknown as HTMLElement, DEFAULT_PHYSICS_CONFIG, reporter);
    controllers.push(controller);
    const renderer = mocks.renderers[first];
    await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0)] }, HOLDS);
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold9', 0.05, 0)])], HOLDS);
    const changes = vi.fn();
    const conflicts = vi.fn();
    controller.onChange(changes);
    controller.onGhostConflictsChange(conflicts);
    changes.mockClear();
    conflicts.mockClear();
    renderer.render.mockImplementation(() => { throw new Error('render'); });
    frame();
    expect(reporter).toHaveBeenCalledOnce();
    expect(() => controller.exportState()).toThrow('non e disponibile');
    await expect(controller.restoreState({ camera: null, holds: [] }, HOLDS)).rejects.toThrow('non e disponibile');
    await expect(controller.setGhostRoutes([], HOLDS)).rejects.toThrow('non e disponibile');
    await expect(controller.generateRoutePreview()).rejects.toThrow('non e disponibile');
    controller.setReadOnly(true);
    controller.setGhostVisibility(true);
    expect(controller.removeHold('Hold1')).toBe(false);
    expect(debug().readOnly).toBe(false);
    expect(debug().ghostVisible).toBe(false);
    expect(debug().ghostCount).toBe(1);
    expect(controller.ghostConflicts()).toHaveLength(1);
    expect(controller.changeCount()).toBe(0);
    expect(changes).not.toHaveBeenCalled();
    expect(conflicts).not.toHaveBeenCalled();
    models.forEach(resource => expect(resource.dispose).not.toHaveBeenCalled());
  });
});

describe('coerenza fra modello grafico e collider', () => {
  /** Impronta valida ma diversa dal sourceHash del collider CUBE. */
  const OTHER = `sha256:${'b'.repeat(64)}`;
  const MISMATCH = /Il modello grafico della presa Hold2 non corrisponde alla sua geometria fisica \(collider\): la presa non viene usata\. Ricarica la pagina; se il problema persiste riavvia il server\./;

  /** Scena con reporter degli errori non bloccanti e Hold2 servita con un GLB diverso da quello del collider. */
  async function mismatchedScene() {
    const reporter = vi.fn();
    vi.mocked(loadHoldModel).mockImplementation(async (definition) => {
      const resource = model(definition);
      return definition.id === 'Hold2' ? Object.assign(resource, { sourceFingerprint: OTHER }) : resource;
    });
    const controller = await createWallScene(new ElementStub() as unknown as HTMLElement, new ElementStub() as unknown as HTMLElement,
      DEFAULT_PHYSICS_CONFIG, reporter);
    controllers.push(controller);
    return { controller, reporter };
  }

  it('rifiuta l aggiunta di una presa il cui GLB non corrisponde al collider e rilascia il modello', async () => {
    const { controller, reporter } = await mismatchedScene();
    const failure = await controller.addHold(HOLDS[1]).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(AppError);
    expect((failure as AppError).publicMessage).toMatch(MISMATCH);
    expect((failure as AppError).category).toBe('AssetLoad');
    expect(controller.hasHold('Hold2')).toBe(false);
    expect(debug().holdInstanceIds).toEqual([]);
    expect(debug().rigidBodyCount).toBe(1);
    expect(models[0].dispose).toHaveBeenCalledOnce();
    // L'errore arriva al chiamante dell'aggiunta (catalogo), non anche al reporter della scena.
    expect(reporter).not.toHaveBeenCalled();
    // Una presa coerente resta inseribile.
    await controller.addHold(HOLDS[0]);
    expect(controller.hasHold('Hold1')).toBe(true);
  });

  it('salta nel ripristino e nelle ombre la presa non corrispondente, segnalandone il motivo', async () => {
    const { controller, reporter } = await mismatchedScene();
    const result = await controller.restoreState({ camera: null, holds: [attachedAt('Hold1', 0, 0), attachedAt('Hold2', 1, 0)] }, HOLDS);
    expect(result).toEqual({ restored: ['Hold1'], skipped: ['Hold2'] });
    expect(debug().holdInstanceIds).toEqual(['Hold1']);
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold2', 0, 1), attachedAt('Hold3', 2, 0)])], HOLDS);
    expect(controller.ghostSkipped()).toEqual([{ routeId: 'r2', routeName: 'Via r2', holdId: 'Hold2' }]);
    expect(debug().ghostCount).toBe(1);
    // Ogni modello rifiutato e rilasciato (nessun riferimento perso); quelli in uso restano.
    models.filter(resource => resource.definition.id === 'Hold2').forEach(resource => expect(resource.dispose).toHaveBeenCalledOnce());
    expect(models.filter(resource => resource.definition.id === 'Hold2')).toHaveLength(2);
    models.filter(resource => resource.definition.id !== 'Hold2').forEach(resource => expect(resource.dispose).not.toHaveBeenCalled());
    expect(reporter).toHaveBeenCalledTimes(2);
    reporter.mock.calls.forEach(([error]) => expect((error as AppError).publicMessage).toMatch(MISMATCH));
  });

  it('senza crypto.subtle carica le prese senza verifica e lo segnala una sola volta', async () => {
    const reporter = vi.fn();
    vi.mocked(loadHoldModel).mockImplementation(async (definition) => Object.assign(model(definition), { sourceFingerprint: null }));
    const controller = await createWallScene(new ElementStub() as unknown as HTMLElement, new ElementStub() as unknown as HTMLElement,
      DEFAULT_PHYSICS_CONFIG, reporter);
    controllers.push(controller);
    await controller.addHold(HOLDS[0]);
    await controller.addHold(HOLDS[1]);
    await controller.setGhostRoutes([ghostRoute('r2', [attachedAt('Hold3', 2, 0)])], HOLDS);
    expect(controller.hasHold('Hold1')).toBe(true);
    expect(controller.hasHold('Hold2')).toBe(true);
    expect(debug().ghostCount).toBe(1);
    expect(reporter).toHaveBeenCalledOnce();
    expect(reporter.mock.calls[0][0]).toMatchObject({
      category: 'Configuration',
      publicMessage: expect.stringContaining('contesto sicuro (https o localhost)'),
    });
  });
});
