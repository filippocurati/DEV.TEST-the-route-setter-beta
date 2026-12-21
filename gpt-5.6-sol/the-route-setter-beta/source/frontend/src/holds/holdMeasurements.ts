import { Box3, Object3D, Vector3 } from 'three';

/** Ingombro di una presa in millimetri lungo gli assi del modello. */
export interface HoldDimensions {
  /** Larghezza lungo X (parallela alla parete). */
  readonly widthMm: number;
  /** Altezza lungo Y (verso l'alto). */
  readonly heightMm: number;
  /** Profondita lungo Z (asse uscente dalla parete). */
  readonly depthMm: number;
}

/** Unita del GLB: metri. */
const MILLIMETERS_PER_METER = 1000;

/**
 * Misura il bounding box allineato agli assi del modello nello spazio mondo, sulle dimensioni
 * reali del GLB (in metri) convertite in millimetri. La traslazione di centratura non le altera.
 */
export function measureHold(object: Object3D): HoldDimensions {
  object.updateWorldMatrix(true, true);
  const size = new Box3().setFromObject(object).getSize(new Vector3());
  return dimensionsFromSize(size);
}

/** Converte la dimensione di un bounding box in metri nelle tre misure in millimetri. */
export function dimensionsFromSize(size: Vector3): HoldDimensions {
  const toMm = (value: number): number => (Number.isFinite(value) ? Math.max(0, value) * MILLIMETERS_PER_METER : 0);
  return { widthMm: toMm(size.x), heightMm: toMm(size.y), depthMm: toMm(size.z) };
}

/** Formatta una misura in millimetri: un decimale sotto i 100 mm, intero oltre. */
export function formatMillimeters(value: number): string {
  const digits = value < 100 ? 1 : 0;
  return `${new Intl.NumberFormat('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)} mm`;
}
