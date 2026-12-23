import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  computeRoutePreviewFraming,
  ROUTE_PREVIEW_HEIGHT,
  ROUTE_PREVIEW_JPEG_QUALITY,
  ROUTE_PREVIEW_WIDTH,
} from '../../src/export/routePreview';

const WALL = new Box3(new Vector3(-5, 0, -1), new Vector3(5, 4, 0.5));

/** Verifica che tutti gli spigoli del box cadano nel frustum della camera calcolata. */
function expectInsideView(framing: ReturnType<typeof computeRoutePreviewFraming>, bounds: Box3, limit = 1): void {
  const camera = new PerspectiveCamera(framing.fov, framing.aspect, framing.near, framing.far);
  camera.position.fromArray(framing.position);
  camera.lookAt(new Vector3().fromArray(framing.target));
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
    const projected = new Vector3(x, y, z).project(camera);
    expect(Math.abs(projected.x)).toBeLessThanOrEqual(limit + 1e-9);
    expect(Math.abs(projected.y)).toBeLessThanOrEqual(limit + 1e-9);
    expect(projected.z).toBeGreaterThan(-1);
    expect(projected.z).toBeLessThan(1);
  }
}

describe('inquadratura della miniatura della via', () => {
  it('produce un JPG 640x480', () => {
    expect([ROUTE_PREVIEW_WIDTH, ROUTE_PREVIEW_HEIGHT]).toEqual([640, 480]);
    expect(ROUTE_PREVIEW_JPEG_QUALITY).toBeGreaterThan(0);
    expect(ROUTE_PREVIEW_JPEG_QUALITY).toBeLessThanOrEqual(1);
  });

  it('guarda frontalmente il centro delle prese con il margine richiesto', () => {
    const holds = new Box3(new Vector3(-2, 1, 0), new Vector3(1, 3.5, 0.2));
    const framing = computeRoutePreviewFraming(holds, WALL, 42);
    expect(framing.target).toEqual([-0.5, 2.25, 0.1]);
    // Direzione -Z: stessa x e y di target, camera sul fronte della parete (+Z).
    expect(framing.position.slice(0, 2)).toEqual([-0.5, 2.25]);
    expect(framing.position[2]).toBeGreaterThan(holds.max.z);
    expect(framing.aspect).toBeCloseTo(4 / 3, 12);
    expectInsideView(framing, holds, 1 / 1.15);
    // Il margine non e eccessivo: il lato vincolante (altezza) occupa quasi tutto il campo.
    const camera = new PerspectiveCamera(framing.fov, framing.aspect, framing.near, framing.far);
    camera.position.fromArray(framing.position);
    camera.lookAt(new Vector3().fromArray(framing.target));
    camera.updateMatrixWorld(true);
    const corner = new Vector3(holds.max.x, holds.max.y, holds.max.z).project(camera);
    expect(corner.y).toBeCloseTo(1 / 1.15, 6);
    expect(corner.x).toBeLessThan(1 / 1.15);
  });

  it('adatta il lato vincolante anche per vie orizzontali', () => {
    const holds = new Box3(new Vector3(0, 0, 0), new Vector3(4, 0.6, 0.1));
    const framing = computeRoutePreviewFraming(holds, WALL, 42);
    expectInsideView(framing, holds, 1 / 1.15);
    const camera = new PerspectiveCamera(framing.fov, framing.aspect, framing.near, framing.far);
    camera.position.fromArray(framing.position);
    camera.lookAt(new Vector3().fromArray(framing.target));
    camera.updateMatrixWorld(true);
    expect(new Vector3(4, 0.6, 0.1).project(camera).x).toBeCloseTo(1 / 1.15, 6);
  });

  it('mantiene un lato minimo di 1 m per una sola presa piccola', () => {
    const holds = new Box3(new Vector3(0.9, 1.9, 0), new Vector3(1.1, 2.1, 0.1));
    const framing = computeRoutePreviewFraming(holds, WALL, 42);
    expectInsideView(framing, new Box3(new Vector3(0.5, 1.5, 0.1), new Vector3(1.5, 2.5, 0.1)), 1);
    expect(framing.target[0]).toBeCloseTo(1, 12);
    expect(framing.target[1]).toBeCloseTo(2, 12);
  });

  it('inquadra tutta la parete se la via non ha prese', () => {
    const framing = computeRoutePreviewFraming(null, WALL, 42);
    expect(framing.target).toEqual([0, 2, -0.25]);
    expectInsideView(framing, WALL, 1);
  });

  it('rifiuta box o parametri non validi senza produrre una camera', () => {
    expect(() => computeRoutePreviewFraming(null, new Box3(), 42)).toThrow('parete');
    expect(() => computeRoutePreviewFraming(null, WALL, 0)).toThrow('inquadratura');
    // Un box di prese vuoto (Box3 iniziale, infinito) ricade sull'intera parete.
    expect(computeRoutePreviewFraming(new Box3(), WALL, 42)).toEqual(computeRoutePreviewFraming(null, WALL, 42));
  });
});
