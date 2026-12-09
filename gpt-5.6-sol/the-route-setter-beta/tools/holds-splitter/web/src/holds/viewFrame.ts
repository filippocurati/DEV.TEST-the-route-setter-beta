import { Raycaster, Vector2, type Camera, type Object3D } from 'three';

/**
 * Riferimento del modello del visualizzatore (<code>view.glb</code>).
 *
 * Il server scrive il modello nella stessa convenzione dell'export (§5.3): riferimento della presa (§5.1) in metri,
 * Z uscente dalla parete, nessuna trasformazione di nodo. Il passaggio ai millimetri della presa è quindi solo un
 * fattore 1000, senza specchiature né scambi di assi; il gemello lato server è <code>HoldViewFrame</code>.
 */
export const MM_PER_METER = 1000;

/** Punto in tre coordinate. */
export interface Xyz {
  x: number;
  y: number;
  z: number;
}

/** Da un punto del modello del visualizzatore (metri) ai millimetri della presa, arrotondati al centesimo. */
export function viewToHoldMm(point: Xyz): [number, number, number] {
  const round = (value: number) => Math.round(value * MM_PER_METER * 100) / 100;
  return [round(point.x), round(point.y), round(point.z)];
}

/** Dai millimetri della presa al riferimento del modello del visualizzatore (metri). */
export function holdMmToView(mm: readonly number[]): Xyz {
  return { x: mm[0] / MM_PER_METER, y: mm[1] / MM_PER_METER, z: mm[2] / MM_PER_METER };
}

/**
 * Punto del modello sotto il cursore, nel riferimento della presa (mm). <code>ndc</code> sono le coordinate
 * normalizzate del clic (−1…1, Y verso l'alto). Il modello deve essere caricato senza trasformazioni
 * (posizione, rotazione e scala neutre), come fa il visualizzatore.
 */
export function pickHoldPoint(ndc: { x: number; y: number }, camera: Camera, model: Object3D): [number, number, number] | null {
  const raycaster = new Raycaster();
  raycaster.setFromCamera(new Vector2(ndc.x, ndc.y), camera);
  model.updateMatrixWorld(true);
  const hit = raycaster.intersectObject(model, true)[0];
  return hit ? viewToHoldMm(hit.point) : null;
}

/** Coordinate normalizzate di un clic dentro un elemento. */
export function clickToNdc(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): { x: number; y: number } {
  return {
    x: ((clientX - rect.left) / rect.width) * 2 - 1,
    y: -((clientY - rect.top) / rect.height) * 2 + 1,
  };
}

/** Inquadratura di una scatola: posizione della camera e punto osservato. */
export interface CameraFit {
  position: Xyz;
  target: Xyz;
  up: Xyz;
  near: number;
  far: number;
}

/**
 * Inquadra una scatola (metri) con una camera prospettica: la camera guarda dalla direzione indicata (dal lato
 * uscente dalla parete, leggermente dal basso e di lato), con l'asse Y della presa verso l'alto dell'immagine,
 * come nella vista dall'alto dell'Identificazione.
 */
export function fitCamera(
  min: Xyz,
  max: Xyz,
  fovDeg: number,
  aspect: number,
  direction: Xyz = { x: 0.35, y: -0.6, z: 1 },
  margin = 1.15,
): CameraFit {
  const target = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
  const radius = Math.max(1e-4, 0.5 * Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z));
  const vertical = (fovDeg * Math.PI) / 180;
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * aspect);
  const distance = (radius * margin) / Math.sin(Math.min(vertical, horizontal) / 2);
  const length = Math.hypot(direction.x, direction.y, direction.z);
  return {
    position: {
      x: target.x + (direction.x / length) * distance,
      y: target.y + (direction.y / length) * distance,
      z: target.z + (direction.z / length) * distance,
    },
    target,
    up: { x: 0, y: 1, z: 0 },
    near: Math.max(1e-4, distance - radius * 2),
    far: distance + radius * 4,
  };
}
