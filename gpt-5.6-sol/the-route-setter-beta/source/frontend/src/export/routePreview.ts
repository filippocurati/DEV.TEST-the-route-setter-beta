/** Dimensioni e qualita fisse della miniatura della via (limite backend: 1 MB). */
export const ROUTE_PREVIEW_WIDTH = 640;
export const ROUTE_PREVIEW_HEIGHT = 480;
export const ROUTE_PREVIEW_JPEG_QUALITY = 0.85;
/** Margine relativo aggiunto attorno al bounding box inquadrato. */
export const ROUTE_PREVIEW_MARGIN = 0.15;
/** Lato minimo inquadrato: una via con una sola presa mostra comunque il contesto della parete. */
export const ROUTE_PREVIEW_MIN_EXTENT_METERS = 1;

/** Coordinate cartesiane senza dipendenze da Three.js. */
export interface PreviewPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Bounding box allineato agli assi world. */
export interface PreviewBounds {
  readonly min: PreviewPoint;
  readonly max: PreviewPoint;
}

/** Camera prospettica frontale calcolata per la miniatura. */
export interface RoutePreviewFraming {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly near: number;
  readonly far: number;
  readonly fov: number;
  readonly aspect: number;
}

/**
 * Calcola una vista frontale (camera sul lato +Z, direzione -Z, alto +Y) che contiene il bounding box
 * delle prese con il margine indicato; senza prese inquadra l'intera parete. Il box e adattato sul suo
 * piano frontale, quindi l'intero volume resta nel campo visivo. Funzione pura, senza WebGL.
 */
export function computeRoutePreviewFraming(
  holdBounds: PreviewBounds | null,
  wallBounds: PreviewBounds,
  fovDegrees: number,
  aspect = ROUTE_PREVIEW_WIDTH / ROUTE_PREVIEW_HEIGHT,
  margin = ROUTE_PREVIEW_MARGIN,
  minExtent = ROUTE_PREVIEW_MIN_EXTENT_METERS,
): RoutePreviewFraming {
  if (!isFiniteBounds(wallBounds)) throw new Error('Il bounding box della parete non e valido.');
  if (!(fovDegrees > 0 && fovDegrees < 180) || !(aspect > 0) || !(margin >= 0) || !(minExtent >= 0)) {
    throw new Error('Parametri di inquadratura non validi.');
  }
  const useHolds = holdBounds !== null && isFiniteBounds(holdBounds);
  const source = useHolds ? holdBounds : wallBounds;
  const extent = useHolds ? minExtent : 1e-3;
  const center = {
    x: (source.min.x + source.max.x) / 2,
    y: (source.min.y + source.max.y) / 2,
    z: (source.min.z + source.max.z) / 2,
  };
  const halfWidth = Math.max(source.max.x - source.min.x, extent) / 2 * (1 + margin);
  const halfHeight = Math.max(source.max.y - source.min.y, extent) / 2 * (1 + margin);
  const tangent = Math.tan(fovDegrees * Math.PI / 360);
  const distance = Math.max(halfHeight / tangent, halfWidth / (tangent * aspect));
  const cameraZ = source.max.z + distance;
  const wallDepth = Math.max(
    wallBounds.max.x - wallBounds.min.x, wallBounds.max.y - wallBounds.min.y, wallBounds.max.z - wallBounds.min.z, 1,
  );
  return {
    position: [center.x, center.y, cameraZ],
    target: [center.x, center.y, center.z],
    near: Math.max(distance / 10_000, 0.001),
    far: Math.max(cameraZ - wallBounds.min.z, distance) + wallDepth * 2,
    fov: fovDegrees,
    aspect,
  };
}

/** Accetta soltanto box finiti e non invertiti. */
function isFiniteBounds(bounds: PreviewBounds): boolean {
  return [bounds.min.x, bounds.min.y, bounds.min.z, bounds.max.x, bounds.max.y, bounds.max.z].every(Number.isFinite)
    && bounds.min.x <= bounds.max.x && bounds.min.y <= bounds.max.y && bounds.min.z <= bounds.max.z;
}
