import type { HoldManifest } from '../api/holdApi';

/** Posa serializzata di una presa della via, indipendente da Three.js e Rapier. */
export interface HoldPlacement {
  readonly holdId: string;
  readonly physicalState: 'detached' | 'attached';
  readonly position: readonly [number, number, number];
  /** Quaternione nell'ordine x, y, z, w. */
  readonly rotation: readonly [number, number, number, number];
  readonly attachmentNormal: readonly [number, number, number] | null;
  readonly contactPoint: readonly [number, number, number] | null;
  readonly contactFeatureId: number | null;
  readonly twistRadians: number;
}

/** Inquadratura salvata insieme alla via. */
export interface CameraPlacement {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

/** Contenuto della scena serializzabile in una revisione. */
export interface RouteSceneState {
  readonly camera: CameraPlacement | null;
  readonly holds: readonly HoldPlacement[];
}

/** Prese di un'altra via della stessa zona mostrate come ombre di riferimento. */
export interface GhostRoute {
  readonly routeId: string;
  readonly routeName: string;
  readonly holds: readonly HoldPlacement[];
  /** Catalogo della via, se diverso da quello della via corrente: gli id `HoldN` si ripetono fra i set. */
  readonly manifest?: readonly HoldManifest[];
}

/** Prese di un'altra revisione della stessa via mostrate a confronto con un colore proprio. */
export interface RevisionOverlay {
  readonly revision: number;
  /** Colore della revisione come intero RGB (0xRRGGBB). */
  readonly color: number;
  readonly holds: readonly HoldPlacement[];
}

/** Presa di una revisione a confronto non caricata (modello assente, collider non pronto o asset non valido). */
export interface RevisionOverlaySkippedHold {
  readonly revision: number;
  readonly holdId: string;
}

/** Compenetrazione fra una presa della via corrente e un'ombra di un'altra via. */
export interface GhostConflict {
  readonly holdId: string;
  readonly ghostRouteId: string;
  readonly ghostRouteName: string;
  readonly ghostHoldId: string;
}

/** Ombra non caricata (modello assente dal manifest, collider non pronto o asset non valido). */
export interface GhostSkippedHold {
  readonly routeId: string;
  readonly routeName: string;
  readonly holdId: string;
}

/** Esito del ripristino: prese ricreate e prese saltate, nell'ordine dello stato salvato. */
export interface RouteRestoreResult {
  readonly restored: string[];
  readonly skipped: string[];
}
