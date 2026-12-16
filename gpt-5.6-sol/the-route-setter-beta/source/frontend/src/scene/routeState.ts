import { Quaternion, Vector3 } from 'three';
import type { CameraPlacement, HoldPlacement } from '../routes/routeTypes';

/** Posa salvata convertita in oggetti Three.js e verificata, pronta per ricreare l'istanza. */
export interface ParsedHoldPlacement {
  readonly holdId: string;
  readonly physicalState: 'detached' | 'attached';
  readonly position: Vector3;
  readonly rotation: Quaternion;
  readonly attachmentNormal: Vector3 | null;
  /** Normale locale corrente: asse +Z della presa agganciata, +Z world per la presa sganciata. */
  readonly currentNormal: Vector3;
  readonly contactPoint: Vector3 | null;
  readonly contactFeatureId: number | null;
  readonly twistRadians: number;
}

/** Stato di contatto di un'istanza in scena, nella forma usata dal controller. */
export interface HoldPoseState {
  readonly physicalState: 'detached' | 'attached';
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly rotation: { readonly x: number; readonly y: number; readonly z: number; readonly w: number };
  readonly attachmentNormal: Vector3 | null;
  readonly contactPoint: Vector3 | null;
  readonly contactFeatureId: number | null;
  readonly twistRadians: number;
}

/** Serializza lo stato di un'istanza in una posa indipendente da Three.js e Rapier. */
export function toHoldPlacement(holdId: string, state: HoldPoseState): HoldPlacement {
  return {
    holdId,
    physicalState: state.physicalState,
    position: [state.position.x, state.position.y, state.position.z],
    rotation: [state.rotation.x, state.rotation.y, state.rotation.z, state.rotation.w],
    attachmentNormal: state.attachmentNormal ? vectorTuple(state.attachmentNormal) : null,
    contactPoint: state.contactPoint ? vectorTuple(state.contactPoint) : null,
    contactFeatureId: state.contactFeatureId,
    twistRadians: state.twistRadians,
  };
}

/**
 * Verifica e converte una posa salvata. Restituisce null per dati non ripristinabili: numeri non finiti,
 * quaternione o normale nulli, presa agganciata priva di punto o normale di contatto.
 */
export function parseHoldPlacement(placement: HoldPlacement): ParsedHoldPlacement | null {
  if (!placement || typeof placement.holdId !== 'string' || placement.holdId.length === 0) return null;
  if (placement.physicalState !== 'attached' && placement.physicalState !== 'detached') return null;
  const position = parseVector(placement.position);
  const rotation = parseRotation(placement.rotation);
  if (!position || !rotation || !Number.isFinite(placement.twistRadians)) return null;
  const attachmentNormal = placement.attachmentNormal === null ? null : parseDirection(placement.attachmentNormal);
  const contactPoint = placement.contactPoint === null ? null : parseVector(placement.contactPoint);
  if (attachmentNormal === undefined || contactPoint === undefined) return null;
  const featureId = placement.contactFeatureId;
  if (featureId !== null && !(Number.isSafeInteger(featureId) && featureId >= 0)) return null;
  if (placement.physicalState === 'attached' && (!attachmentNormal || !contactPoint)) return null;
  return {
    holdId: placement.holdId,
    physicalState: placement.physicalState,
    position,
    rotation,
    attachmentNormal,
    currentNormal: placement.physicalState === 'attached'
      ? new Vector3(0, 0, 1).applyQuaternion(rotation).normalize()
      : new Vector3(0, 0, 1),
    contactPoint,
    contactFeatureId: featureId,
    twistRadians: placement.twistRadians,
  };
}

/** Converte la camera salvata, rifiutando valori non finiti o posizione coincidente con il target. */
export function parseCameraPlacement(camera: CameraPlacement | null): { position: Vector3; target: Vector3 } | null {
  if (!camera) return null;
  const position = parseVector(camera.position);
  const target = parseVector(camera.target);
  if (!position || !target || position.distanceTo(target) < 1e-9) return null;
  return { position, target };
}

/** Converte un vettore Three.js nella tupla serializzata. */
function vectorTuple(vector: Vector3): [number, number, number] {
  return [vector.x, vector.y, vector.z];
}

/** Restituisce undefined per una tupla assente o non finita. */
function parseVector(value: readonly number[] | null | undefined): Vector3 | undefined {
  if (!Array.isArray(value) || value.length !== 3 || !value.every((component) => Number.isFinite(component))) return undefined;
  return new Vector3(value[0], value[1], value[2]);
}

/** Restituisce una direzione normalizzata, oppure undefined se nulla o non finita. */
function parseDirection(value: readonly number[]): Vector3 | undefined {
  const vector = parseVector(value);
  if (!vector || vector.lengthSq() < 1e-16) return undefined;
  return vector.normalize();
}

/** Restituisce un quaternione unitario, oppure undefined se nullo o non finito. */
function parseRotation(value: readonly number[] | null | undefined): Quaternion | undefined {
  if (!Array.isArray(value) || value.length !== 4 || !value.every((component) => Number.isFinite(component))) return undefined;
  const rotation = new Quaternion(value[0], value[1], value[2], value[3]);
  if (rotation.lengthSq() < 1e-16) return undefined;
  return rotation.normalize();
}
