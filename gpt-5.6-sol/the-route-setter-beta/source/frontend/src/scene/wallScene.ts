import {
  ACESFilmicToneMapping,
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  Group,
  Material,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  MOUSE,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Vector3,
  Vector2,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { fetchHoldCollider, type HoldColliderDocument, type HoldManifest } from '../api/holdApi';
import { generateGuideImage, renderSceneToJpeg, type CameraSnapshot, type GuideImageResult } from '../export/guideImage';
import {
  computeRoutePreviewFraming,
  ROUTE_PREVIEW_HEIGHT,
  ROUTE_PREVIEW_JPEG_QUALITY,
  ROUTE_PREVIEW_WIDTH,
} from '../export/routePreview';
import { findGhostConflicts, sameGhostConflicts, type GhostHull, type PosedHull } from '../physics/ghostConflicts';
import type {
  CameraPlacement,
  GhostConflict,
  GhostRoute,
  GhostSkippedHold,
  RevisionOverlay,
  RevisionOverlaySkippedHold,
  RouteRestoreResult,
  RouteSceneState,
} from '../routes/routeTypes';
import { parseCameraPlacement, parseHoldPlacement, toHoldPlacement, type ParsedHoldPlacement } from './routeState';
import {
  assertModelMatchesCollider,
  assertPlausibleHoldCollider,
  disposeObject3D,
  loadHoldModel,
  UNVERIFIABLE_MODEL_MESSAGE,
  type HoldModelResource,
} from '../holds/holdResources';
import { takeUnverifiableNotice } from '../holds/modelFingerprint';
import { AppError } from '../errors/AppError';
import { ROTATION_STEP_RADIANS, TRANSLATION_STEP_METERS } from '../input/holdCommands';
import type {
  InteractionMode,
  InteractionSnapshot,
  MoveDirection,
  RotationDirection,
  SceneActionResult,
  ScreenRect,
  TargetPreview,
  ViewportPoint,
} from '../interaction/interactionTypes';
import {
  clampTargetDiameter,
  createTargetAdjacency,
  createTargetSamples,
  selectDominantSurface,
  type SurfaceSampleHit,
} from '../interaction/targetSampling';
import { PhysicsWorld, scaledConvexShape } from '../physics/physicsWorld';
import { HOLD_PENETRATION_TOLERANCE_METERS, type PhysicsConfig } from '../config/physicsConfig';
import type { KinematicPhysicsObject, PoseValidation, PoseDiagnostic, PosePathValidation } from '../physics/physicsWorld';
import {
  addTwistAroundNormal,
  orientationFromNormal,
  projectAxisOnTangent,
  resolveContactNormal,
  transportOrientationToNormal,
  twistFromOrientation,
} from '../physics/snapMath';
import { loadWall } from './wallLoader';
import {
  computeSpawnBackoff,
  createSpawnCandidateOffsets,
  createViewSpawnOffsets,
  SPAWN_GRID_MARGIN_METERS,
  SPAWN_GRID_STEP_METERS,
} from './spawnCandidates';

// Oltre la tolleranza di penetrazione: una presa appoggiata non risulta coperta dalla sua stessa parete.
const WALL_OCCLUSION_MARGIN_METERS = 0.002;
const MIN_CAMERA_DISTANCE_METERS = 0.05;

/** Riferimenti della scena esposti esclusivamente per diagnostica e test E2E. */
export interface WallSceneDebug {
  /** Indica il blocco definitivo dei comandi dopo un fault della scena. */
  readonly failed?: boolean;
  readonly collisionTolerancesMm: { readonly wall: number; readonly holds: number };
  readonly lastPoseDiagnostic: PoseDiagnostic | null;
  readonly wallLoaded: boolean;
  readonly triMeshVertexCount: number;
  readonly triMeshIndexCount: number;
  readonly cameraPosition: readonly number[];
  readonly controlsTarget: readonly number[];
  readonly wallCenter: readonly number[];
  readonly wallMaxDimension: number;
  readonly physicsReady: boolean;
  readonly gravity: readonly number[];
  readonly wallBodyFixed: boolean;
  readonly wallColliderReady: boolean;
  readonly holdInstanceIds: readonly string[];
  readonly selectedHoldId: string | null;
  readonly selectedHoldPosition: readonly number[] | null;
  readonly selectedHoldRotation: readonly number[] | null;
  readonly selectedHoldBodyValid: boolean;
  readonly holdScreenPositions: Readonly<Record<string, readonly number[]>>;
  readonly rigidBodyCount: number;
  readonly colliderCount: number;
  readonly holdStates: Readonly<Record<string, {
    readonly physicalState: 'detached' | 'attached';
    readonly distanceFromWallCenter: number;
    readonly localNormal: readonly number[];
    readonly intersectsAtSpawn: boolean;
    readonly spawnOffset: readonly number[];
    readonly spawnCandidateIndex: number;
    readonly contactPoint: readonly number[] | null;
    readonly attachmentNormal: readonly number[] | null;
    readonly twistRadians: number;
  }>>;
  readonly wallFrontReference: readonly number[];
  readonly lastExportCamera: CameraSnapshot | null;
  readonly lastExportDimensions: readonly number[] | null;
  readonly cameraQuaternion: readonly number[];
  readonly cameraFov: number;
  readonly cameraZoom: number;
  readonly cameraNear: number;
  readonly cameraFar: number;
  readonly cameraAspect: number;
  readonly interactionMode: InteractionMode;
  readonly targetVisible: boolean;
  readonly orbitControlsEnabled: boolean;
  readonly dragPreview: InteractionSnapshot['dragPreview'];
  readonly previewObjectCount: number;
  readonly lastActionResult: SceneActionResult | null;
  readonly dragCandidatePosition: readonly number[] | null;
  readonly targetNormal: readonly number[] | null;
  readonly targetShadowPosition: readonly number[] | null;
  readonly poseValidationCount: number;
  readonly dragCandidateNormal: readonly number[] | null;
  readonly dragCandidateFeatureId: number | null;
  readonly dragCandidateEndpointAvailable: boolean;
  readonly dragShadowVisible: boolean;
  readonly contactFeatureId: number | null;
  /** Scena aperta in sola lettura: niente selezione, trasformazioni o aggiunte. */
  readonly readOnly: boolean;
  /** Contatore delle mutazioni confermate; il ripristino non lo incrementa. */
  readonly changeCount: number;
  /** Ripristino della via in corso. */
  readonly restoring: boolean;
  /** Visibilita richiesta per le ombre delle altre vie. */
  readonly ghostVisible: boolean;
  /** Numero di prese ombra caricate (indipendente dalla visibilita). */
  readonly ghostCount: number;
  /** Vie con almeno un'ombra caricata, in ordine di caricamento. */
  readonly ghostRouteIds: readonly string[];
  /** Ombre saltate perche non caricabili. */
  readonly ghostSkipped: readonly GhostSkippedHold[];
  /** Conflitti presa-ombra correnti, calcolati anche a ombre nascoste. */
  readonly ghostConflicts: readonly GhostConflict[];
  /** Numero di ombre con il materiale rosso di conflitto. */
  readonly ghostConflictObjectCount: number;
  /** Prese della via evidenziate in rosso per una compenetrazione (solo a ombre visibili, mai negli export). */
  readonly conflictHighlightedHoldIds: readonly string[];
  /** Centro proiettato (NDC) di ogni ombra, con chiave `routeId/holdId`. */
  readonly ghostScreenPositions: Readonly<Record<string, readonly number[]>>;
  /** Confronto fra revisioni attivo: le prese della via sono attenuate in grigio. */
  readonly revisionComparisonActive: boolean;
  /** Prese delle altre revisioni a confronto, con revisione e colore (#rrggbb). */
  readonly revisionOverlayHolds: readonly { readonly revision: number; readonly holdId: string; readonly color: string }[];
  /** Prese della via attenuate in grigio dal confronto fra revisioni. */
  readonly mutedHoldIds: readonly string[];
  /** Prese della via assenti o spostate nella revisione a confronto, mostrate rosse a strisce. */
  readonly missingHoldIds: readonly string[];
  /** Camera usata dall'ultima miniatura della via generata. */
  readonly lastRoutePreviewCamera: { readonly position: readonly number[]; readonly target: readonly number[] } | null;
}

/** Misure del rendering e delle validazioni raccolte durante una sessione di benchmark. */
export interface PerformanceSnapshot {
  readonly active: boolean;
  readonly startedAt: number | null;
  readonly stoppedAt: number | null;
  readonly renderTimestamps: readonly number[];
  readonly renderDurations: readonly number[];
  readonly endpointDurations: readonly number[];
  readonly renderCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly canvasCssSize: readonly [number, number];
  readonly drawingBufferSize: readonly [number, number];
  readonly webglVersion: string;
  readonly webglVendor: string;
  readonly webglRenderer: string;
}

/** Controlli diagnostici per delimitare una raccolta di misure riproducibile. */
export interface PerformanceController {
  /** Azzera le misure e avvia la raccolta, con animazione camera opzionale. */
  start(options?: { animateCamera?: boolean }): void;
  /** Seleziona una presa esistente per lo scenario misurato. */
  selectHold(id: string): boolean;
  /** Ferma la raccolta e restituisce le misure finali. */
  stop(): PerformanceSnapshot;
  /** Legge le misure correnti senza interrompere la raccolta. */
  snapshot(): PerformanceSnapshot;
}

/** Controlli pubblici della scena usati dal catalogo senza esporre Three.js o Rapier alla UI. */
export interface WallSceneController {
  /** Rilascia risorse, listener e callback della scena; chiamate ripetute sono innocue. */
  dispose(): void;
  /** Carica e inserisce una presa pronta, annullando le risorse parziali in caso di errore. */
  addHold(hold: HoldManifest): Promise<void>;
  /** Rimuove la presa indicata e libera le risorse della sua istanza. */
  removeHold(id: string): boolean;
  /** Verifica la presenza di un'istanza del modello nella scena. */
  hasHold(id: string): boolean;
  /** Legge l'identificativo selezionato, oppure null in assenza di selezione. */
  selectedHoldId(): string | null;
  /** Rimuove evidenziazione e selezione correnti. */
  clearSelection(): void;
  /** Espone lo stato necessario alla UI senza fornire oggetti fisici o grafici. */
  interactionSnapshot(): InteractionSnapshot;
  /** Registra un osservatore dello stato e restituisce la relativa disiscrizione. */
  onInteractionChange(listener: (snapshot: InteractionSnapshot) => void): () => void;
  /** Entra nella scelta del bersaglio per la presa sganciata selezionata. */
  beginAttachTargeting(): SceneActionResult;
  /** Accoda la posizione del bersaglio e restituisce l'anteprima corrente. */
  updateAttachTarget(point: ViewportPoint): TargetPreview | null;
  /** Campiona il bersaglio e applica l'aggancio solo su una posa valida. */
  commitAttachTarget(point: ViewportPoint): SceneActionResult;
  /** Cerca una posa libera davanti alla parete e ripristina l'orientamento iniziale. */
  detachSelected(): SceneActionResult;
  /** Attiva la modalita di traslazione per una presa agganciata. */
  beginMoving(): SceneActionResult;
  /** Applica un passo tangenziale limitato da superficie e collisioni lungo il percorso. */
  moveSelected(direction: MoveDirection): SceneActionResult;
  /** Crea l'anteprima di traslazione libera o vincolata a un asse dello schermo. */
  beginMoveDrag(direction: MoveDirection | 'free', point: ViewportPoint, pointerId: number): SceneActionResult;
  /** Proietta la richiesta sulla parete senza modificare la posa fisica. */
  updateMoveDrag(point: ViewportPoint, pointerId: number): void;
  /** Conclude il drag applicando soltanto un endpoint fisicamente valido. */
  commitMoveDrag(pointerId: number): SceneActionResult;
  /** Attiva la modalita di rotazione per una presa agganciata. */
  beginRotating(): SceneActionResult;
  /** Applica passi angolari limitati dalle collisioni lungo la rotazione. */
  rotateSelected(direction: RotationDirection, steps?: number): SceneActionResult;
  /** Crea l'anteprima di rotazione associata al puntatore indicato. */
  beginRotationDrag(point: ViewportPoint, pointerId: number): SceneActionResult;
  /** Aggiorna l'angolo candidato quantizzato senza alterare il corpo fisico. */
  updateRotationDrag(point: ViewportPoint, pointerId: number): void;
  /** Conclude il drag applicando soltanto un orientamento finale valido. */
  commitRotationDrag(pointerId: number): SceneActionResult;
  /** Elimina l'anteprima e rilascia la cattura del puntatore senza commit. */
  cancelTransformDrag(): void;
  /** Termina il gesto e riporta la scena alla modalita inattiva. */
  cancelInteraction(): void;
  /** Abilita o sospende i controlli orbitali della camera. */
  setOrbitEnabled(enabled: boolean): void;
  /** Esporta l'immagine guida ripristinando lo stato interattivo al termine; ombre escluse. */
  generateGuideImage(): Promise<GuideImageResult>;
  /** Serializza camera e prese della via corrente (pose fisiche confermate, mai le anteprime). */
  exportState(): RouteSceneState;
  /**
   * Ricrea la via nella posa salvata su una scena senza prese, senza ricerca di spawn ne validazione;
   * salta le prese assenti dal manifest, con collider non Ready, non caricabili o con dati non validi.
   * Non incrementa changeCount. Rifiuta se la scena contiene gia prese o un ripristino e in corso.
   */
  restoreState(state: RouteSceneState, manifest: readonly HoldManifest[]): Promise<RouteRestoreResult>;
  /** Attiva la sola lettura: annulla selezione e gesti, poi rifiuta selezione, trasformazioni e aggiunte. */
  setReadOnly(readOnly: boolean): void;
  /** Contatore delle mutazioni confermate (aggiunta, rimozione, aggancio, sgancio, movimento, rotazione). */
  changeCount(): number;
  /** Registra un osservatore del contatore (chiamato subito con il valore corrente) e restituisce la disiscrizione. */
  onChange(listener: (changeCount: number) => void): () => void;
  /** Genera la miniatura JPG 640x480 frontale sulle prese della via, senza ombre, overlay ed evidenziazioni. */
  generateRoutePreview(): Promise<Blob>;
  /** Sostituisce le ombre delle altre vie, risolte nel catalogo della via o in `manifest`; le prese non caricabili sono saltate (vedi ghostSkipped). */
  setGhostRoutes(routes: readonly GhostRoute[], manifest: readonly HoldManifest[]): Promise<void>;
  /** Mostra o nasconde le ombre; i conflitti restano calcolati anche a ombre nascoste. */
  setGhostVisibility(visible: boolean): void;
  /** Conflitti correnti fra prese della via e ombre, in ordine deterministico. */
  ghostConflicts(): readonly GhostConflict[];
  /** Ombre saltate dall'ultimo setGhostRoutes completato. */
  ghostSkipped(): readonly GhostSkippedHold[];
  /** Registra un osservatore dei conflitti (chiamato subito con l'elenco corrente, poi solo se cambia). */
  onGhostConflictsChange(listener: (conflicts: readonly GhostConflict[]) => void): () => void;
  /**
   * Mostra le prese di altre revisioni della via, ciascuna revisione con il suo colore, e attenua in grigio
   * le prese della via; quelle indicate in `missingHoldIds` (assenti o spostate nella revisione a confronto)
   * diventano rosse a strisce. Durante il confronto le ombre delle altre vie non sono colorate di rosso.
   * Solo grafica: niente fisica, picking, export ne miniatura. Restituisce le prese non caricabili.
   */
  setRevisionComparison(
    revisions: readonly RevisionOverlay[],
    manifest: readonly HoldManifest[],
    missingHoldIds?: readonly string[],
  ): Promise<readonly RevisionOverlaySkippedHold[]>;
  /** Rimuove le prese delle revisioni a confronto e ripristina l'aspetto delle prese della via. */
  clearRevisionComparison(): void;
}

/** Risorse della presa istanziata e stato di contatto necessario alle trasformazioni. */
interface HoldSceneInstance {
  readonly id: string;
  readonly model: HoldModelResource;
  readonly object: Group;
  readonly physics: KinematicPhysicsObject;
  readonly unbind: () => void;
  readonly originalMaterials: ReadonlyMap<Mesh, Material | Material[]>;
  /** Materiali derivati (selezione e/o conflitto) attualmente assegnati, da rilasciare al cambio di aspetto. */
  readonly highlightedMaterials: Map<Mesh, Material | Material[]>;
  /** Aspetto applicato ai materiali derivati; ORIGINAL_APPEARANCE equivale ai materiali del modello. */
  appearance: HoldAppearance;
  physicalState: 'detached' | 'attached';
  attachmentNormal: Vector3 | null;
  currentNormal: Vector3;
  readonly initialRotation: Quaternion;
  readonly intersectsAtSpawn: boolean;
  readonly pickPointLocal: Vector3;
  readonly spawnOffset: Vector2;
  readonly spawnCandidateIndex: number;
  contactPoint: Vector3 | null;
  contactFeatureId: number | null;
  twistRadians: number;
  readonly baseDiameterMeters: number;
  readonly baseFootprint: readonly Vector3[];
}

/**
 * Evidenziazioni indipendenti di una presa della via: selezione e compenetrazione con un'ombra;
 * `muted` (confronto fra revisioni) la rende grigia come un'ombra e `missing` (presa assente o spostata
 * nella revisione a confronto) rossa a strisce: entrambe prevalgono sulle altre.
 */
interface HoldAppearance {
  readonly selected: boolean;
  readonly conflict: boolean;
  readonly muted: boolean;
  readonly missing: boolean;
}

/** Aspetto originale del modello: nessun materiale derivato. */
const ORIGINAL_APPEARANCE: HoldAppearance = Object.freeze({ selected: false, conflict: false, muted: false, missing: false });
/** Aspetto delle prese della via invariate durante il confronto fra revisioni. */
const MUTED_APPEARANCE: HoldAppearance = Object.freeze({ selected: false, conflict: false, muted: true, missing: false });
/** Aspetto delle prese della via che nella revisione a confronto mancano o sono in un'altra posizione. */
const MISSING_APPEARANCE: HoldAppearance = Object.freeze({ selected: false, conflict: false, muted: false, missing: true });
/** Rosso e chiaro delle strisce diagonali (in pixel di schermo) delle prese non presenti nella revisione. */
const MISSING_HOLD_COLOR = 0xe11d1d;
const MISSING_STRIPE_COLOR = 0xfff1ec;
const MISSING_STRIPE_PERIOD_PX = 10;
/** Tinta e opacita delle prese della via attenuate: le stesse delle ombre delle altre vie. */
const MUTED_HOLD_COLOR = 0x9aa0a6;
const MUTED_HOLD_OPACITY = 0.35;
/** Opacita delle prese delle revisioni a confronto. */
const REVISION_OVERLAY_OPACITY = 0.9;
/** Tinta delle prese della via e delle ombre coinvolte in una compenetrazione. */
const CONFLICT_COLOR = 0xff2a1a;
/** Opacita della presa della via in conflitto: lascia vedere l'ombra che compenetra. */
const CONFLICT_HOLD_OPACITY = 0.5;
/** Ordine di disegno delle ombre in conflitto: dopo prese, ombre neutre e anteprime. */
const GHOST_CONFLICT_RENDER_ORDER = 10;

/** Asset di una presa caricati e verificati, condivisi da inserimento, ripristino e ombre. */
interface LoadedHoldAssets {
  readonly model: HoldModelResource;
  readonly vertices: readonly number[];
  readonly indices: readonly number[];
  readonly collider: RAPIER.ColliderDesc;
  readonly baseFootprint: Vector3[];
  readonly baseDiameterMeters: number;
}

/** Presa di un'altra via mostrata come riferimento: solo grafica, hull fuori dal mondo Rapier. */
interface GhostSceneInstance {
  readonly key: string;
  readonly model: HoldModelResource;
  readonly object: Group;
  readonly meshes: readonly Mesh[];
  readonly hull: GhostHull;
  readonly worldCenter: Vector3;
  conflicting: boolean;
}

/** Presa di un'altra revisione della via mostrata a confronto: solo grafica, nessun corpo fisico. */
interface RevisionOverlayInstance {
  readonly revision: number;
  readonly holdId: string;
  readonly color: number;
  readonly model: HoldModelResource;
  readonly object: Group;
}

/** Mantiene posa iniziale, candidato e shadow separati fino alla validazione del rilascio. */
interface TransformDragSession {
  readonly kind: 'move' | 'rotate';
  readonly pointerId: number;
  readonly holdId: string;
  readonly startPosition: Vector3;
  readonly startRotation: Quaternion;
  readonly startContactPoint: Vector3;
  readonly startNormal: Vector3;
  readonly startTwist: number;
  readonly startScreenPoint: ViewportPoint;
  readonly pointerStartPoint: ViewportPoint;
  readonly moveDirection: MoveDirection | 'free' | null;
  readonly screenAxis: Vector2 | null;
  readonly shadow: Group;
  readonly previousOrbitEnabled: boolean;
  lastPointerAngle: number;
  accumulatedAngle: number;
  candidatePosition: Vector3;
  candidateRotation: Quaternion;
  candidateNormal: Vector3;
  candidateFeatureId: number;
  candidateEndpointAvailable: boolean;
  candidateTwist: number;
  candidateScreenPoint: ViewportPoint;
  requestedScreenPoint: ViewportPoint;
}

declare global {
  /** Espone i soli agganci diagnostici opzionali della scena e del benchmark. */
  interface Window {
    __ROUTE_SETTER_SCENE__?: WallSceneDebug;
    __ROUTE_SETTER_PERFORMANCE__?: PerformanceController;
  }
}

/**
 * Crea la scena con bootstrap transazionale e rendering interattivo.
 * Gli errori asincroni di caricamento restano rejection; onError riceve i fault dei callback scena.
 */
export async function createWallScene(
  container: HTMLElement,
  status: HTMLElement,
  physicsConfig: PhysicsConfig,
  onError?: (error: unknown) => void,
): Promise<WallSceneController> {
  let disposed = false;
  let failed = false;
  const releases: Array<() => void> = [];
  /** Esegue tutti i rilasci anche quando una risorsa non puo essere liberata. */
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    for (const release of releases.reverse()) {
      try { release(); } catch { /* Non interrompe il cleanup delle altre risorse. */ }
    }
    releases.length = 0;
  }
  try {
  const scene = new Scene();
  scene.background = new Color(0x101713);
  const previewGroup = new Group();
  previewGroup.name = 'HoldPreviewGroup';
  scene.add(previewGroup);
  // Ombre delle altre vie: gruppo separato, mai passato a picking o raycast, nascosto negli export.
  const ghostGroup = new Group();
  ghostGroup.name = 'RouteGhostGroup';
  ghostGroup.visible = false;
  scene.add(ghostGroup);
  const ghostMaterial = createGhostMaterial(0x9aa0a6, 0.35);
  // L'ombra in conflitto e per definizione dentro o dietro la presa che la compenetra:
  // e disegnata sopra la geometria, senza depth test, per restare visibile attraverso la presa.
  const ghostConflictMaterial = createGhostMaterial(CONFLICT_COLOR, 0.85, true);
  releases.push(() => { ghostMaterial.dispose(); ghostConflictMaterial.dispose(); });
  // Prese delle altre revisioni a confronto: gruppo separato, mai nel picking, nascosto negli export.
  const revisionGroup = new Group();
  revisionGroup.name = 'RevisionComparisonGroup';
  scene.add(revisionGroup);

  const camera = new PerspectiveCamera(42, 1, 0.01, 100_000);
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  releases.push(() => renderer.domElement.remove(), () => renderer.forceContextLoss(), () => renderer.dispose());
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.tabIndex = 0;
  renderer.domElement.dataset.sceneCanvas = 'true';
  container.append(renderer.domElement);
  const performanceEnabled = new URLSearchParams(window.location.search).get('performance') === '1';
  let performanceActive = false;
  let performanceStartedAt: number | null = null;
  let performanceStoppedAt: number | null = null;
  let renderTimestamps: number[] = [];
  let renderDurations: number[] = [];
  let endpointDurations: number[] = [];
  let performanceCameraPosition: Vector3 | null = null;
  let performanceFrame: number | null = null;

  const controls = new OrbitControls(camera, renderer.domElement);
  releases.push(() => controls.dispose());
  controls.enableDamping = false;
  controls.screenSpacePanning = true;

  scene.add(new AmbientLight(0xffffff, 1.4));
  const keyLight = new DirectionalLight(0xfff3df, 3.2);
  keyLight.position.set(1, 2, 4);
  scene.add(keyLight);
  const fillLight = new DirectionalLight(0xb9d8ff, 1.6);
  fillLight.position.set(-3, 1, -2);
  scene.add(fillLight);

  const wall = await loadWall();
  releases.push(() => disposeObject3D(wall.object));
  scene.add(wall.object);
  const frontReference = findFrontReference(wall.object, wall.center, wall.bounds);
  const spawnCandidates = createSpawnCandidateOffsets({
    halfWidth: wall.size.x / 2,
    halfHeight: wall.size.y / 2,
    step: SPAWN_GRID_STEP_METERS,
    margin: SPAWN_GRID_MARGIN_METERS,
  });
  status.textContent = 'Inizializzazione fisica...';
  const physics = await PhysicsWorld.create(wall.triMesh, physicsConfig);
  releases.push(() => physics.dispose());
  const holdInstances = new Map<string, HoldSceneInstance>();
  const pendingHolds = new Set<string>();
  const colliderDocuments = new Map<string, Promise<HoldColliderDocument>>();
  const interactionListeners = new Set<(snapshot: InteractionSnapshot) => void>();
  const raycaster = new Raycaster();
  const targetSamples = createTargetSamples();
  const targetAdjacency = createTargetAdjacency(targetSamples);
  let selectedHoldId: string | null = null;
  let interactionMode: InteractionMode = 'idle';
  let targetPreview: TargetPreview | null = null;
  let targetInvalidUntil = 0;
  let targetResetTimer: ReturnType<typeof setTimeout> | null = null;
  let targetingShadow: Group | null = null;
  let exporting = false;
  let lastActionResult: SceneActionResult | null = null;
  let dragSession: TransformDragSession | null = null;
  let poseValidationCount = 0;
  let lastExportCamera: CameraSnapshot | null = null;
  let lastExportDimensions: readonly number[] | null = null;
  let renderFrame: number | null = null;
  let targetFrame: number | null = null;
  let pendingTargetPoint: ViewportPoint | null = null;
  let freeMoveFrame: number | null = null;
  let pendingFreeMove: { point: ViewportPoint; pointerId: number } | null = null;
  let resizePending = false;
  let pointerDownPosition: ViewportPoint | null = null;
  let suppressNextSelectionClick = false;
  let freeMovePointer: { id: number; start: ViewportPoint; dragging: boolean } | null = null;
  let readOnly = false;
  let restoring = false;
  let changeCounter = 0;
  const changeListeners = new Set<(changeCount: number) => void>();
  let ghosts: GhostSceneInstance[] = [];
  let ghostSkippedHolds: readonly GhostSkippedHold[] = [];
  let ghostGeneration = 0;
  let currentGhostConflicts: readonly GhostConflict[] = Object.freeze([]);
  const ghostConflictListeners = new Set<(conflicts: readonly GhostConflict[]) => void>();
  // Prese della via coinvolte nei conflitti correnti, aggiornate solo da refreshGhostConflicts.
  let conflictingHoldIds: ReadonlySet<string> = new Set();
  let lastRoutePreviewCamera: WallSceneDebug['lastRoutePreviewCamera'] = null;
  let revisionOverlays: RevisionOverlayInstance[] = [];
  let revisionMaterials: MeshStandardMaterial[] = [];
  let comparisonActive = false;
  let comparisonGeneration = 0;
  let missingHoldIds = new Set<string>();
  releases.push(() => {
    comparisonGeneration += 1;
    releaseRevisionOverlays();
  });
  releases.push(() => {
    ghostGeneration += 1;
    changeListeners.clear();
    ghostConflictListeners.clear();
    releaseGhosts(ghosts);
    ghosts = [];
  });
  releases.push(() => {
    interactionListeners.clear();
    if (renderFrame !== null) cancelAnimationFrame(renderFrame);
    if (performanceFrame !== null) cancelAnimationFrame(performanceFrame);
    for (const release of [clearTarget, cancelFreeMoveFrame, cancelTransformDrag]) {
      try { release(); } catch { /* Completa il rilascio anche con una preview danneggiata. */ }
    }
    for (const instance of holdInstances.values()) {
      for (const release of [
        instance.unbind,
        () => setHoldAppearance(instance, ORIGINAL_APPEARANCE),
        () => instance.object.removeFromParent(),
        () => instance.model.dispose(),
      ]) {
        try { release(); } catch { /* Continua con le altre risorse della scena. */ }
      }
    }
    holdInstances.clear();
    selectedHoldId = null;
    setMode('idle');
    colliderDocuments.clear();
    delete window.__ROUTE_SETTER_SCENE__;
    delete window.__ROUTE_SETTER_PERFORMANCE__;
  });

  /** Contiene gli errori dei callback senza richiamare il reporter ricorsivamente. */
  function guarded<T extends unknown[]>(callback: (...args: T) => void): (...args: T) => void {
    return (...args) => {
      if (disposed || failed) return;
      try { callback(...args); }
      catch (error) {
        failed = true;
        if (renderFrame !== null) cancelAnimationFrame(renderFrame);
        if (performanceFrame !== null) cancelAnimationFrame(performanceFrame);
        renderFrame = performanceFrame = null;
        performanceActive = false;
        performanceCameraPosition = null;
        for (const cleanup of [clearTarget, cancelTransformDrag]) {
          try { cleanup(); } catch { /* Il reporter riceve l'errore originale. */ }
        }
        setMode('idle');
        controls.enabled = false;
        try { updateDebugState(); } catch { /* La diagnostica non sostituisce l'errore originale. */ }
        const snapshot = getInteractionSnapshot();
        for (const listener of [...interactionListeners]) {
          try { listener(snapshot); } catch { /* Un osservatore guasto non blocca gli altri. */ }
        }
        try { onError?.(error); } catch { /* Evita errori globali dal reporter. */ }
      }
    };
  }

  /** Blocca un comando pubblico conservandone firma ed esito senza mutare lo stato fermo. */
  function activeCommand<Args extends unknown[], Result>(
    command: (...args: Args) => Result,
    unavailable: () => Result,
  ): (...args: Args) => Result {
    return (...args) => disposed || failed ? unavailable() : command(...args);
  }

  /** Restituisce un esito neutro senza aggiornare diagnostica o ultimo comando. */
  function unavailableAction(): SceneActionResult {
    return { status: 'not-available', message: 'La scena non e disponibile.' };
  }

  /** Registra eventi canvas con boundary e rimozione deterministica. */
  function listen<K extends keyof HTMLElementEventMap>(
    type: K, callback: (event: HTMLElementEventMap[K]) => void, capture = false,
  ): void {
    const listener = guarded(callback);
    renderer.domElement.addEventListener(type, listener, capture);
    releases.push(() => renderer.domElement.removeEventListener(type, listener, capture));
  }
  frameWall(camera, controls, wall.bounds, wall.center, wall.size);
  status.textContent = 'Parete pronta';
  status.dataset.state = 'ready';

  const updateDebugState = (): void => {
    if (disposed) return;
    window.__ROUTE_SETTER_SCENE__ = {
      failed,
      wallLoaded: true,
      collisionTolerancesMm: { wall: physics.wallPenetrationToleranceMeters * 1000, holds: HOLD_PENETRATION_TOLERANCE_METERS * 1000 },
      lastPoseDiagnostic: physics.lastPoseDiagnostic,
      triMeshVertexCount: wall.triMesh.vertices.length / 3,
      triMeshIndexCount: wall.triMesh.indices.length,
      cameraPosition: camera.position.toArray(),
      cameraQuaternion: camera.quaternion.toArray(),
      cameraFov: camera.fov,
      cameraZoom: camera.zoom,
      cameraNear: camera.near,
      cameraFar: camera.far,
      cameraAspect: camera.aspect,
      controlsTarget: controls.target.toArray(),
      wallCenter: wall.center.toArray(),
      wallMaxDimension: Math.max(wall.size.x, wall.size.y, wall.size.z),
      physicsReady: true,
      gravity: [physics.world.gravity.x, physics.world.gravity.y, physics.world.gravity.z],
      wallBodyFixed: physics.wallBody.isFixed(),
      wallColliderReady: physics.wallCollider.isValid(),
      holdInstanceIds: [...holdInstances.keys()],
      selectedHoldId,
      selectedHoldPosition: selectedHoldId
        ? holdInstances.get(selectedHoldId)?.object.position.toArray() ?? null
        : null,
      selectedHoldRotation: selectedHoldId
        ? holdInstances.get(selectedHoldId)?.object.quaternion.toArray() ?? null
        : null,
      selectedHoldBodyValid: selectedHoldId
        ? holdInstances.get(selectedHoldId)?.physics.body.isValid() ?? false
        : false,
      holdScreenPositions: Object.fromEntries(
        [...holdInstances].map(([id, instance]) => [id, projectCachedPickPoint(instance, camera)]),
      ),
      rigidBodyCount: physics.world.bodies.len(),
      colliderCount: physics.world.colliders.len(),
      holdStates: Object.fromEntries(
        [...holdInstances].map(([id, instance]) => [id, {
          physicalState: instance.physicalState,
          distanceFromWallCenter: instance.object.position.distanceTo(wall.center),
          localNormal: instance.currentNormal.toArray(),
          intersectsAtSpawn: instance.intersectsAtSpawn,
          spawnOffset: instance.spawnOffset.toArray(),
          spawnCandidateIndex: instance.spawnCandidateIndex,
          contactPoint: instance.contactPoint?.toArray() ?? null,
          attachmentNormal: instance.attachmentNormal?.toArray() ?? null,
          twistRadians: instance.twistRadians,
        }]),
      ),
      wallFrontReference: frontReference.toArray(),
      lastExportCamera,
      lastExportDimensions,
      interactionMode,
      targetVisible: targetPreview?.visible ?? false,
      orbitControlsEnabled: controls.enabled,
      previewObjectCount: previewGroup.children.length,
      lastActionResult,
      dragCandidatePosition: dragSession?.candidatePosition.toArray() ?? null,
      targetNormal: targetingShadow && targetPreview
        ? new Vector3(0, 0, 1).applyQuaternion(targetingShadow.quaternion).toArray()
        : null,
      targetShadowPosition: targetingShadow?.visible ? targetingShadow.position.toArray() : null,
      poseValidationCount,
      dragCandidateNormal: dragSession?.candidateNormal.toArray() ?? null,
      dragCandidateFeatureId: dragSession?.candidateFeatureId ?? null,
      dragCandidateEndpointAvailable: dragSession?.candidateEndpointAvailable ?? false,
      dragShadowVisible: dragSession?.shadow.visible ?? false,
      contactFeatureId: selectedHoldId ? holdInstances.get(selectedHoldId)?.contactFeatureId ?? null : null,
      readOnly,
      changeCount: changeCounter,
      restoring,
      ghostVisible: ghostGroup.visible,
      ghostCount: ghosts.length,
      ghostRouteIds: [...new Set(ghosts.map((ghost) => ghost.hull.routeId))],
      ghostSkipped: ghostSkippedHolds,
      ghostConflicts: currentGhostConflicts,
      ghostConflictObjectCount: ghosts.filter((ghost) => ghost.conflicting).length,
      conflictHighlightedHoldIds: [...holdInstances.values()]
        .filter((instance) => instance.appearance.conflict).map((instance) => instance.id),
      ghostScreenPositions: Object.fromEntries(ghosts.map((ghost) => {
        const projected = ghost.worldCenter.clone().project(camera);
        return [ghost.key, [projected.x, projected.y]];
      })),
      revisionComparisonActive: comparisonActive,
      revisionOverlayHolds: revisionOverlays.map((overlay) => ({
        revision: overlay.revision,
        holdId: overlay.holdId,
        color: `#${overlay.color.toString(16).padStart(6, '0')}`,
      })),
      mutedHoldIds: [...holdInstances.values()].filter((instance) => instance.appearance.muted).map((instance) => instance.id),
      missingHoldIds: [...holdInstances.values()].filter((instance) => instance.appearance.missing).map((instance) => instance.id),
      lastRoutePreviewCamera,
      dragPreview: dragSession ? {
        kind: dragSession.kind,
        start: dragSession.startScreenPoint,
        requested: dragSession.requestedScreenPoint,
        candidate: dragSession.candidateScreenPoint,
        angleDegrees: dragSession.kind === 'rotate'
          ? MathUtils.radToDeg(dragSession.candidateTwist - dragSession.startTwist)
          : null,
      } : null,
    };
  };
  const getInteractionSnapshot = (): InteractionSnapshot => {
    if (failed || disposed) return {
      failed: true, selected: null, mode: 'idle', target: null,
      exporting: false, lastActionResult, dragPreview: null,
    };
    const selected = selectedHoldId ? holdInstances.get(selectedHoldId) : undefined;
    return {
      failed: false,
      selected: selected ? {
        id: selected.id,
        physicalState: selected.physicalState,
        screenBounds: projectObjectBounds(selected.object, camera, renderer.domElement),
        contactScreenPoint: selected.contactPoint
          ? projectWorldPoint(selected.contactPoint, camera, renderer.domElement)
          : null,
      } : null,
      mode: interactionMode,
      target: targetPreview,
      exporting,
      lastActionResult,
      dragPreview: dragSession ? {
        kind: dragSession.kind,
        start: dragSession.startScreenPoint,
        requested: dragSession.requestedScreenPoint,
        candidate: dragSession.candidateScreenPoint,
        angleDegrees: dragSession.kind === 'rotate'
          ? MathUtils.radToDeg(dragSession.candidateTwist - dragSession.startTwist)
          : null,
      } : null,
    };
  };
  const notifyInteraction = (): void => {
    if (disposed || failed) return;
    updateDebugState();
    const snapshot = getInteractionSnapshot();
    interactionListeners.forEach((listener) => listener(snapshot));
  };
  let renderPending = false;
  const render = (): void => {
    if (disposed || failed) return;
    updateDebugState();
    if (renderPending) return;
    renderPending = true;
    renderFrame = requestAnimationFrame(guarded(() => {
      renderFrame = null;
      renderPending = false;
      const renderStartedAt = performance.now();
      renderer.render(scene, camera);
      if (performanceActive) {
        renderTimestamps.push(renderStartedAt);
        renderDurations.push(performance.now() - renderStartedAt);
      }
      notifyInteraction();
    }));
  };
  if (performanceEnabled) {
    const performanceSnapshot = (): PerformanceSnapshot => {
      const context = renderer.getContext();
      const debugInfo = context.getExtension('WEBGL_debug_renderer_info');
      const bounds = renderer.domElement.getBoundingClientRect();
      return {
        active: performanceActive,
        startedAt: performanceStartedAt,
        stoppedAt: performanceStoppedAt,
        renderTimestamps: [...renderTimestamps],
        renderDurations: [...renderDurations],
        endpointDurations: [...endpointDurations],
        renderCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        canvasCssSize: [bounds.width, bounds.height],
        drawingBufferSize: [renderer.domElement.width, renderer.domElement.height],
        webglVersion: String(context.getParameter(context.VERSION)),
        webglVendor: String(context.getParameter(debugInfo?.UNMASKED_VENDOR_WEBGL ?? context.VENDOR)),
        webglRenderer: String(context.getParameter(debugInfo?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER)),
      };
    };
    window.__ROUTE_SETTER_PERFORMANCE__ = {
      start: (options = {}) => {
        if (failed || disposed) return;
        if (performanceFrame !== null) cancelAnimationFrame(performanceFrame);
        performanceFrame = null;
        renderTimestamps = [];
        renderDurations = [];
        endpointDurations = [];
        performanceStartedAt = performance.now();
        performanceStoppedAt = null;
        performanceCameraPosition = options.animateCamera === false ? null : camera.position.clone();
        performanceActive = true;
        // La modalita di sola telemetria registra render e commit senza muovere la camera.
        if (options.animateCamera === false) return;
        const benchmarkFrame = guarded((now: number): void => {
          if (!performanceActive || !performanceCameraPosition || performanceStartedAt === null) return;
          const offset = performanceCameraPosition.clone().sub(controls.target);
          offset.applyAxisAngle(new Vector3(0, 1, 0), Math.sin((now - performanceStartedAt) / 2_000) * 0.08);
          camera.position.copy(controls.target).add(offset);
          camera.lookAt(controls.target);
          const renderStartedAt = performance.now();
          renderer.render(scene, camera);
          renderTimestamps.push(renderStartedAt);
          renderDurations.push(performance.now() - renderStartedAt);
          performanceFrame = requestAnimationFrame(benchmarkFrame);
        });
        performanceFrame = requestAnimationFrame(benchmarkFrame);
      },
      selectHold: (id) => {
        if (failed || disposed) return false;
        if (!holdInstances.has(id)) return false;
        setSelection(id);
        render();
        return true;
      },
      stop: () => {
        if (failed || disposed) return performanceSnapshot();
        performanceActive = false;
        if (performanceFrame !== null) cancelAnimationFrame(performanceFrame);
        performanceFrame = null;
        performanceStoppedAt = performance.now();
        if (performanceCameraPosition) {
          camera.position.copy(performanceCameraPosition);
          camera.lookAt(controls.target);
          performanceCameraPosition = null;
          render();
        }
        return performanceSnapshot();
      },
      snapshot: performanceSnapshot,
    };
  }
  /** Ricalcola il target solo su variazioni camera, non sulle notifiche di rendering. */
  const cameraChanged = guarded((): void => {
    camera.updateMatrixWorld(true);
    if (pendingTargetPoint) updateAttachTarget(pendingTargetPoint);
    render();
  });
  controls.addEventListener('change', cameraChanged);
  releases.push(() => controls.removeEventListener('change', cameraChanged));
  updateDebugState();

  /** Applica l'ultimo resize soltanto quando non esiste una trasformazione in anteprima. */
  const resize = (): void => {
    if (disposed || failed) return;
    if (dragSession) { resizePending = true; return; }
    resizePending = false;
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (pendingTargetPoint) updateAttachTarget(pendingTargetPoint);
    render();
  };
  const resizeObserver = new ResizeObserver(guarded(resize));
  releases.push(() => resizeObserver.disconnect());
  resizeObserver.observe(container);
  resize();

  listen('pointermove', (event) => {
    if (interactionMode !== 'attach-targeting' || event.pointerType !== 'mouse') return;
    const bounds = renderer.domElement.getBoundingClientRect();
    const nextPoint = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    if (targetInvalidUntil > 0 && targetPreview
      && Math.hypot(nextPoint.x - targetPreview.center.x, nextPoint.y - targetPreview.center.y) > 1) {
      targetInvalidUntil = 0;
      if (targetResetTimer !== null) clearTimeout(targetResetTimer);
      targetResetTimer = null;
    }
    pendingTargetPoint = nextPoint;
    if (targetFrame !== null) return;
    targetFrame = requestAnimationFrame(guarded(() => {
      targetFrame = null;
      if (pendingTargetPoint) updateAttachTarget(pendingTargetPoint);
    }));
  });

  listen('pointerdown', (event) => {
    suppressNextSelectionClick = false;
    const bounds = renderer.domElement.getBoundingClientRect();
    pointerDownPosition = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    if (interactionMode === 'moving' && event.pointerType === 'mouse' && event.button === 0 && selectedHoldId) {
      const selected = holdInstances.get(selectedHoldId);
      if (selected && pickVisibleHold(pointerDownPosition, [selected.object])) {
        freeMovePointer = { id: event.pointerId, start: pointerDownPosition, dragging: false };
        renderer.domElement.setPointerCapture(event.pointerId);
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
    }
    if (interactionMode !== 'attach-targeting' || event.pointerType !== 'mouse' || event.button !== 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  listen('pointermove', (event) => {
    if (!freeMovePointer || freeMovePointer.id !== event.pointerId) return;
    const bounds = renderer.domElement.getBoundingClientRect();
    const point = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    if (!freeMovePointer.dragging && Math.hypot(
      point.x - freeMovePointer.start.x,
      point.y - freeMovePointer.start.y,
    ) >= 4) {
      freeMovePointer.dragging = true;
      beginMoveDrag('free', freeMovePointer.start, event.pointerId);
    }
    if (!freeMovePointer.dragging) return;
    pendingFreeMove = { point, pointerId: event.pointerId };
    if (freeMoveFrame !== null) return;
    freeMoveFrame = requestAnimationFrame(guarded(() => {
      freeMoveFrame = null;
      const pending = pendingFreeMove;
      pendingFreeMove = null;
      if (pending) updateMoveDrag(pending.point, pending.pointerId);
    }));
  }, true);

  listen('pointerup', (event) => {
    const bounds = renderer.domElement.getBoundingClientRect();
    const downPosition = pointerDownPosition;
    const wasDrag = downPosition !== null && Math.hypot(
      event.clientX - bounds.left - downPosition.x,
      event.clientY - bounds.top - downPosition.y,
    ) > 4;
    if (wasDrag) suppressNextSelectionClick = true;
    pointerDownPosition = null;
    if (freeMovePointer?.id === event.pointerId) {
      const pointer = freeMovePointer;
      freeMovePointer = null;
      cancelFreeMoveFrame();
      if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
      if (pointer.dragging) {
        updateMoveDrag({ x: event.clientX - bounds.left, y: event.clientY - bounds.top }, event.pointerId);
        commitMoveDrag(event.pointerId);
      }
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (interactionMode !== 'attach-targeting' || event.pointerType !== 'mouse' || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (wasDrag) return;
    const outcome = commitAttachTarget({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
    if (outcome.status === 'applied') suppressNextSelectionClick = true;
  }, true);
  listen('pointercancel', (event) => {
    if (freeMovePointer?.id !== event.pointerId) return;
    cancelTransformDrag();
  });
  listen('lostpointercapture', (event) => {
    if (freeMovePointer?.id !== event.pointerId) return;
    cancelTransformDrag();
  });

  listen('click', (event) => {
    if (suppressNextSelectionClick) {
      suppressNextSelectionClick = false;
      return;
    }
    if (interactionMode === 'attach-targeting' || readOnly) return;
    const bounds = renderer.domElement.getBoundingClientRect();
    // Solo le istanze della via: le ombre non sono mai candidate alla selezione.
    const hit = pickVisibleHold(
      { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
      [...holdInstances.values()].map((instance) => instance.object),
    );
    const id = hit ? findHoldId(hit) : null;
    if (!id && (interactionMode === 'moving' || interactionMode === 'rotating')) return;
    setSelection(id);
    render();
  });

  /** Restituisce la mesh di presa sotto il punto, ignorandola se la parete la copre lungo lo stesso raggio. */
  function pickVisibleHold(point: ViewportPoint, objects: Object3D[]): Object3D | null {
    const bounds = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new Vector2(
      (point.x / bounds.width) * 2 - 1,
      -(point.y / bounds.height) * 2 + 1,
    ), camera);
    const hit = raycaster.intersectObjects(objects, true)[0];
    if (!hit) return null;
    const wallHit = physics.castRayToWall(raycaster.ray.origin, raycaster.ray.direction, hit.distance);
    const margin = physics.wallPenetrationToleranceMeters + WALL_OCCLUSION_MARGIN_METERS;
    return wallHit && wallHit.distance < hit.distance - margin ? null : hit.object;
  }

  /** Cambia modalita; nel targeting il sinistro e riservato, quindi il destro ruota la camera (pan con modificatore). */
  function setMode(mode: InteractionMode): void {
    interactionMode = mode;
    controls.mouseButtons = {
      LEFT: MOUSE.ROTATE,
      MIDDLE: MOUSE.DOLLY,
      RIGHT: mode === 'attach-targeting' ? MOUSE.ROTATE : MOUSE.PAN,
    };
  }

  /** Aggiorna selezione ed evidenziazione garantendo una sola presa attiva. */
  function setSelection(id: string | null): void {
    if (id === selectedHoldId) {
      return;
    }
    clearTarget();
    cancelTransformDrag();
    const previous = selectedInstance();
    selectedHoldId = id && holdInstances.has(id) ? id : null;
    if (previous) refreshHoldAppearance(previous);
    const selected = selectedInstance();
    if (selected) refreshHoldAppearance(selected);
    setMode('idle');
    targetPreview = null;
    notifyInteraction();
  }

  const selectedInstance = (): HoldSceneInstance | undefined => selectedHoldId ? holdInstances.get(selectedHoldId) : undefined;

  /**
   * Allinea l'aspetto della presa a selezione e conflitti correnti. L'evidenza di conflitto segue
   * la visibilita delle ombre; durante gli export la presa torna sempre al suo aspetto originale.
   */
  function refreshHoldAppearance(instance: HoldSceneInstance): void {
    if (exporting || disposed) {
      setHoldAppearance(instance, ORIGINAL_APPEARANCE);
      return;
    }
    // Nel confronto fra revisioni le prese della via sono un riferimento grigio, rosse se la revisione non le ha.
    if (comparisonActive) {
      setHoldAppearance(instance, missingHoldIds.has(instance.id) ? MISSING_APPEARANCE : MUTED_APPEARANCE);
      return;
    }
    setHoldAppearance(instance, {
      selected: instance.id === selectedHoldId,
      conflict: ghostGroup.visible && conflictingHoldIds.has(instance.id),
      muted: false,
      missing: false,
    });
  }

  /** Riallinea l'aspetto di tutte le prese della via (conflitti, visibilita ombre, export). */
  function refreshAllHoldAppearances(): void {
    for (const instance of holdInstances.values()) refreshHoldAppearance(instance);
  }
  const result = (
    status: SceneActionResult['status'],
    message: string,
    reason?: SceneActionResult['reason'],
  ): SceneActionResult => {
    lastActionResult = { status, message, reason };
    updateDebugState();
    return lastActionResult;
  };

  /** Traduce il blocker senza dedurre collisioni da un esito privo di causa fisica. */
  function poseFailure(blocker: PoseValidation['blocker']): Pick<SceneActionResult, 'message' | 'reason'> {
    if (physics.lastPoseDiagnostic?.uncertain) return { message: 'Impossibile verificare questa posizione.', reason: 'path-unresolved' };
    if (blocker === 'wall') return { message: 'Collisione con la parete.', reason: 'wall-collision' };
    if (blocker === 'hold') return { message: 'Collisione con un\'altra presa.', reason: 'hold-collision' };
    return { message: 'Validazione della posa non risolta.', reason: 'path-unresolved' };
  }

  /** Aggiorna il target centrale senza eseguire il campionamento completo. */
  function updateAttachTarget(point: ViewportPoint): TargetPreview | null {
    const instance = selectedInstance();
    if (!instance || instance.physicalState !== 'detached' || interactionMode !== 'attach-targeting') return null;
    pendingTargetPoint = { ...point };
    const hit = raycastWallAt(point);
    if (hit) {
      const ellipse = targetEllipse(instance, hit.point, hit.normal);
      ensureTargetingShadow(instance);
      targetingShadow!.position.copy(hit.point);
      targetingShadow!.quaternion.copy(orientationFromNormal(hit.normal, instance.twistRadians));
      targetingShadow!.visible = true;
      setShadowColor(targetingShadow!, performance.now() < targetInvalidUntil ? 0xff3b30 : 0xffd436);
      targetPreview = {
        center: point,
        diameterPx: targetDiameterPx(instance, hit.point, hit.normal),
        visible: true,
        feedback: performance.now() < targetInvalidUntil ? 'invalid' : 'normal',
        minorAxisRatio: ellipse.ratio,
        rotationRadians: ellipse.rotation,
      };
    } else {
      if (targetingShadow) targetingShadow.visible = false;
      targetPreview = null;
    }
    notifyInteraction();
    render();
    return targetPreview;
  }

  /** Campiona il cerchio, seleziona la superficie dominante e committa una posa valida. */
  function commitAttachTarget(point: ViewportPoint): SceneActionResult {
    const instance = selectedInstance();
    if (!instance || instance.physicalState !== 'detached' || interactionMode !== 'attach-targeting') {
      return result('not-available', 'Aggancio non disponibile.');
    }
    const preview = updateAttachTarget(point);
    const diameterPx = preview?.diameterPx ?? estimateTargetDiameterWithoutCenter(instance, point);
    const hits: SurfaceSampleHit[] = [];
    targetSamples.forEach((sample) => {
      const samplePoint = {
        x: point.x + sample.x * diameterPx / 2,
        y: point.y + sample.y * diameterPx / 2,
      };
      const hit = raycastWallAt(samplePoint);
      if (!hit) return;
      hits.push({
        sampleIndex: sample.index,
        point: hit.point,
        normal: hit.normal,
        cameraDistance: hit.distance,
        stableId: hit.featureId.toString().padStart(12, '0'),
        featureId: hit.featureId,
        screenDistanceSquared: sample.x * sample.x + sample.y * sample.y,
      });
    });
    const dominant = selectDominantSurface(hits, instance.baseDiameterMeters, targetSamples, targetAdjacency);
    if (!dominant) return invalidateTarget('Nessuna superficie valida nel target.', 'no-surface');
    const rotation = orientationFromNormal(dominant.normal, instance.twistRadians);
    const validation = validatePose(instance, dominant.point, rotation, dominant.normal);
    if (!validation.valid) {
      const failure = poseFailure(validation.blocker);
      return invalidateTarget(failure.message, failure.reason);
    }
    physics.setKinematicTransform(instance.physics, dominant.point, rotation);
    instance.physicalState = 'attached';
    instance.attachmentNormal = dominant.normal.clone();
    instance.currentNormal = dominant.normal.clone();
    instance.contactPoint = dominant.point.clone();
    instance.contactFeatureId = dominant.featureId;
    setMode('idle');
    targetPreview = null;
    clearTarget();
    physics.synchronizeRendering();
    commitMutation();
    render();
    return result('applied', 'Presa agganciata.');
  }

  /** Segnala il bersaglio non valido con feedback temporaneo, senza spostare la presa. */
  function invalidateTarget(message: string, reason?: SceneActionResult['reason']): SceneActionResult {
    targetInvalidUntil = performance.now() + 500;
    if (targetResetTimer !== null) clearTimeout(targetResetTimer);
    if (targetPreview) targetPreview = { ...targetPreview, feedback: 'invalid' };
    else targetPreview = {
      center: pendingTargetPoint ?? { x: 0, y: 0 },
      diameterPx: 48,
      visible: true,
      feedback: 'invalid',
      minorAxisRatio: 1,
      rotationRadians: 0,
    };
    const outcome = result('invalid-target', message, reason);
    if (targetingShadow) setShadowColor(targetingShadow, 0xff3b30);
    notifyInteraction();
    targetResetTimer = setTimeout(guarded(() => {
      targetResetTimer = null;
      if (interactionMode === 'attach-targeting' && targetPreview) {
        targetPreview = { ...targetPreview, feedback: 'normal' };
        if (targetingShadow) setShadowColor(targetingShadow, 0xffd436);
        notifyInteraction();
      }
    }), 500);
    return outcome;
  }

  /** Cerca la prima posa detached valida da 50 cm a 10 m. */
  function detachSelected(): SceneActionResult {
    const instance = selectedInstance();
    if (!instance || instance.physicalState !== 'attached' || !instance.contactPoint || !instance.attachmentNormal) {
      return result('not-available', 'Sgancio non disponibile.');
    }
    for (let index = 0; index <= 95; index += 1) {
      const distance = 0.5 + index * 0.1;
      const target = instance.contactPoint.clone().addScaledVector(instance.attachmentNormal, distance);
      if (!validatePose(instance, target, instance.initialRotation, instance.attachmentNormal).valid) continue;
      physics.setKinematicTransform(instance.physics, target, instance.initialRotation);
      instance.physicalState = 'detached';
      instance.attachmentNormal = null;
      instance.currentNormal.set(0, 0, 1);
      instance.contactPoint = null;
      instance.contactFeatureId = null;
      instance.twistRadians = 0;
      setMode('idle');
      physics.synchronizeRendering();
      commitMutation();
      render();
      return result('applied', 'Presa sganciata.');
    }
    return result('blocked', 'Nessuno spazio disponibile per sganciare la presa.');
  }

  /** Avanza lungo la tangente e riproietta anche i passi parziali prima di applicarli. */
  function moveSelected(direction: MoveDirection): SceneActionResult {
    const instance = selectedInstance();
    if (!instance || instance.physicalState !== 'attached' || interactionMode !== 'moving'
      || !instance.attachmentNormal || !instance.contactPoint) {
      return result('not-available', 'Movimento non disponibile.');
    }
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const tangentRight = projectAxisOnTangent(right, instance.currentNormal, new Vector3(1, 0, 0));
    const tangentUp = projectAxisOnTangent(up, instance.currentNormal, new Vector3(0, 1, 0));
    const desired = direction === 'up' ? tangentUp
      : direction === 'down' ? tangentUp.negate()
        : direction === 'right' ? tangentRight
          : tangentRight.negate();
    desired.multiplyScalar(TRANSLATION_STEP_METERS);
    const candidate = instance.contactPoint.clone().add(desired);
    const origin = candidate.clone().addScaledVector(instance.currentNormal, 0.02);
    const hit = physics.castRayToWall(origin, instance.currentNormal.clone().negate(), 0.04);
    if (!hit) return result('blocked', 'Limite della superficie raggiunto.', 'no-surface');
    const point = new Vector3(hit.point.x, hit.point.y, hit.point.z);
    if (point.distanceTo(candidate) > 0.005) {
      return result('blocked', 'Cambio di superficie raggiunto: per passare su un\'altra faccia usa il trascinamento.', 'surface-gap');
    }
    const normal = resolveContactNormal(new Vector3(hit.normal.x, hit.normal.y, hit.normal.z), instance.currentNormal);
    if (normal.dot(instance.currentNormal) < 0) normal.negate();
    if (normal.angleTo(instance.attachmentNormal) > Math.PI / 36) {
      return result('blocked', 'Cambio di inclinazione raggiunto: per passare su un\'altra faccia usa il trascinamento.', 'normal-limit');
    }
    const rotation = orientationFromNormal(normal, instance.twistRadians);
    const currentRotation = instance.physics.body.rotation();
    const path = physics.maximumValidPoseFraction(instance.physics, instance.contactPoint, currentRotation, point, rotation);
    const validFraction = path.fraction;
    // Le verifiche successive del passo parziale non devono sostituire la diagnostica dell'arresto.
    const pathDiagnostic = physics.lastPoseDiagnostic;
    if (validFraction <= 0) return pathResult(path);
    if (validFraction < 1) {
      const partialPoint = instance.contactPoint.clone().lerp(point, validFraction);
      const partialNormal = instance.currentNormal.clone().lerp(normal, validFraction).normalize();
      const partialRotation = new Quaternion(
        currentRotation.x,
        currentRotation.y,
        currentRotation.z,
        currentRotation.w,
      ).slerp(rotation, validFraction);
      const partialHit = physics.castRayToWall(partialPoint.clone().addScaledVector(partialNormal, 0.02), partialNormal.clone().negate(), 0.04);
      if (!partialHit) return result('blocked', 'Limite della superficie raggiunto.', 'no-surface');
      const projected = new Vector3().copy(partialHit.point);
      const projectedNormal = resolveContactNormal(new Vector3().copy(partialHit.normal), partialNormal);
      if (projectedNormal.dot(partialNormal) < 0) projectedNormal.negate();
      if (projected.distanceTo(partialPoint) > 0.005 || projectedNormal.angleTo(instance.attachmentNormal) > Math.PI / 36) return pathResult(path, pathDiagnostic);
      partialRotation.copy(orientationFromNormal(projectedNormal, instance.twistRadians));
      const projectedPath = physics.maximumValidPoseFraction(instance.physics, instance.contactPoint, currentRotation, projected, partialRotation);
      if (projectedPath.fraction < 1 || !validatePose(instance, projected, partialRotation, projectedNormal).valid) return pathResult(path, pathDiagnostic);
      physics.setKinematicTransform(instance.physics, projected, partialRotation);
      instance.currentNormal = projectedNormal;
      instance.contactPoint = projected;
      instance.contactFeatureId = partialHit.featureId;
      physics.synchronizeRendering();
      commitMutation();
      render();
      return pathResult(path, pathDiagnostic);
    }
    const endpoint = validatePose(instance, point, rotation, normal);
    if (!endpoint.valid) return pathResult({ fraction: 0, blocker: endpoint.blocker, unresolved: physics.lastPoseDiagnostic?.uncertain ?? false });
    physics.setKinematicTransform(instance.physics, point, rotation);
    instance.currentNormal = normal;
    instance.contactPoint = point;
    instance.contactFeatureId = hit.featureId;
    physics.synchronizeRendering();
    commitMutation();
    render();
    return result('applied', 'Presa spostata.');
  }

  /** Consuma passi angolari fermandosi alla prima collisione o incertezza del percorso. */
  function rotateSelected(direction: RotationDirection, steps = 1): SceneActionResult {
    const instance = selectedInstance();
    if (!instance || instance.physicalState !== 'attached' || interactionMode !== 'rotating') {
      return result('not-available', 'Rotazione non disponibile.');
    }
    const signedSteps = direction === 'clockwise' ? -Math.abs(steps) : Math.abs(steps);
    let applied = 0;
    let rotated = false;
    let blockedPath: PosePathValidation | null = null;
    let blockedDiagnostic: PoseDiagnostic | null = null;
    for (let index = 0; index < Math.abs(signedSteps); index += 1) {
      const delta = Math.sign(signedSteps) * ROTATION_STEP_RADIANS;
      const current = instance.physics.body.rotation();
      const next = addTwistAroundNormal(
        new Quaternion(current.x, current.y, current.z, current.w),
        instance.currentNormal,
        delta,
      );
      const translation = instance.physics.body.translation();
      const path = physics.maximumValidPoseFraction(instance.physics, translation, current, translation, next);
      if (path.fraction < 1) {
        blockedPath = path;
        blockedDiagnostic = physics.lastPoseDiagnostic;
        if (path.fraction > 0) {
          const partial = new Quaternion().copy(current).slerp(next, path.fraction);
          if (validatePose(instance, translation, partial, instance.currentNormal).valid) {
            physics.setKinematicTransform(instance.physics, translation, partial);
            instance.twistRadians += delta * path.fraction;
            rotated = true;
          }
        }
        break;
      }
      const endpoint = validatePose(instance, translation, next, instance.currentNormal);
      if (!endpoint.valid) {
        blockedPath = { fraction: 0, blocker: endpoint.blocker, unresolved: physics.lastPoseDiagnostic?.uncertain ?? false };
        blockedDiagnostic = physics.lastPoseDiagnostic;
        break;
      }
      physics.setKinematicTransform(instance.physics, instance.physics.body.translation(), next);
      instance.twistRadians += delta;
      applied += 1;
      rotated = true;
    }
    physics.synchronizeRendering();
    // Anche un arresto parziale ha cambiato la posa: e una mutazione confermata.
    if (rotated) commitMutation();
    render();
    if (blockedPath) return pathResult(blockedPath, blockedDiagnostic);
    if (applied === 0) return result('cancelled', 'Nessuna rotazione richiesta.', 'no-change');
    return result('applied', 'Presa ruotata.');
  }

  /** Riserva un gesto di movimento valido e sospende l'orbita durante l'anteprima. */
  function beginMoveDrag(direction: MoveDirection | 'free', point: ViewportPoint, pointerId: number): SceneActionResult {
    const instance = selectedInstance();
    if (!instance || instance.physicalState !== 'attached' || interactionMode !== 'moving'
      || !instance.contactPoint || !instance.attachmentNormal || dragSession) {
      return result('not-available', 'Drag di movimento non disponibile.');
    }
    const axis = direction === 'free' ? null
      : direction === 'up' ? new Vector2(0, -1)
      : direction === 'down' ? new Vector2(0, 1)
        : direction === 'left' ? new Vector2(-1, 0)
          : new Vector2(1, 0);
    dragSession = createDragSession('move', instance, point, pointerId, direction, axis);
    controls.enabled = false;
    notifyInteraction();
    render();
    return result('previewing', 'Anteprima spostamento attiva.');
  }

  /** Trasporta l'orientamento sulla normale colpita; nasconde la shadow se manca la superficie. */
  function updateMoveDrag(point: ViewportPoint, pointerId: number): void {
    const session = dragSession;
    const instance = selectedInstance();
    if (!session || session.kind !== 'move' || session.pointerId !== pointerId
      || !instance || instance.id !== session.holdId || !instance.attachmentNormal) return;
    const delta = new Vector2(point.x - session.pointerStartPoint.x, point.y - session.pointerStartPoint.y);
    // Anche il drag libero conserva l'offset di presa: l'origine segue il delta, non salta sotto il cursore.
    if (session.screenAxis) {
      const scalar = delta.dot(session.screenAxis);
      delta.copy(session.screenAxis).multiplyScalar(scalar);
    }
    const target = { x: session.startScreenPoint.x + delta.x, y: session.startScreenPoint.y + delta.y };
    session.requestedScreenPoint = target;
    const hit = raycastWallAt(target);
    if (hit) {
      const normal = resolveContactNormal(hit.normal, session.candidateNormal);
      if (normal.dot(hit.normal) < 0) normal.negate();
      session.candidatePosition.copy(hit.point);
      session.candidateNormal.copy(normal);
      session.candidateFeatureId = hit.featureId;
      session.candidateRotation.copy(transportOrientationToNormal(session.startRotation, session.startNormal, normal));
      session.candidateTwist = twistFromOrientation(session.candidateRotation, normal);
      session.candidateScreenPoint = target;
      session.candidateEndpointAvailable = true;
      session.shadow.visible = true;
      lastActionResult = result('previewing', 'Anteprima spostamento attiva.');
      applyShadowPose(session);
    } else {
      session.candidateEndpointAvailable = false;
      session.shadow.visible = false;
      lastActionResult = result('surface-limit', 'Nessuna superficie visibile nel punto richiesto.', 'no-surface');
    }
    notifyInteraction();
    render();
  }

  /** Valida solo l'endpoint del drag e aggiorna il contatto dopo un commit riuscito. */
  function commitMoveDrag(pointerId: number): SceneActionResult {
    const startedAt = performance.now();
    const session = dragSession;
    const instance = selectedInstance();
    if (!session || session.kind !== 'move' || session.pointerId !== pointerId || !instance) {
      return result('not-available', 'Nessuna anteprima movimento attiva.');
    }
    // Tornare al punto iniziale non e uno spostamento, neppure con l'errore numerico del raycast.
    const changed = session.candidatePosition.distanceTo(session.startContactPoint) > 1e-8
      && Math.hypot(session.requestedScreenPoint.x - session.startScreenPoint.x,
        session.requestedScreenPoint.y - session.startScreenPoint.y) > 1e-6;
    let outcome: SceneActionResult;
    if (!session.candidateEndpointAvailable) {
      outcome = result('invalid-endpoint', 'Nessuna superficie visibile. Movimento annullato.', 'no-surface');
    } else if (!changed) {
      outcome = result('cancelled', 'Nessuna variazione di posizione.', 'no-change');
    } else {
      const validation = validatePose(instance, session.candidatePosition, session.candidateRotation, session.candidateNormal);
      if (validation.valid) {
        physics.setKinematicTransform(instance.physics, session.candidatePosition, session.candidateRotation);
        instance.contactPoint = session.candidatePosition.clone();
        instance.contactFeatureId = session.candidateFeatureId;
        instance.currentNormal = session.candidateNormal.clone();
        instance.attachmentNormal = session.candidateNormal.clone();
        instance.twistRadians = session.candidateTwist;
        physics.synchronizeRendering();
        commitMutation();
        outcome = result('committed', 'Spostamento applicato.');
      } else {
        const failure = poseFailure(validation.blocker);
        outcome = result('invalid-endpoint', `${failure.message} Movimento annullato.`, failure.reason);
      }
    }
    finishDragSession();
    render();
    if (performanceActive) endpointDurations.push(performance.now() - startedAt);
    return outcome;
  }

  /** Inizializza una shadow di rotazione per la presa agganciata e blocca l'orbita. */
  function beginRotationDrag(point: ViewportPoint, pointerId: number): SceneActionResult {
    const instance = selectedInstance();
    if (!instance || instance.physicalState !== 'attached' || interactionMode !== 'rotating'
      || !instance.contactPoint || dragSession) {
      return result('not-available', 'Drag di rotazione non disponibile.');
    }
    dragSession = createDragSession('rotate', instance, point, pointerId, null, null);
    controls.enabled = false;
    notifyInteraction();
    render();
    return result('previewing', 'Anteprima rotazione attiva.');
  }

  /** Accumula l'angolo del puntatore senza salti al cambio di quadrante e quantizza la shadow. */
  function updateRotationDrag(point: ViewportPoint, pointerId: number): void {
    const session = dragSession;
    if (!session || session.kind !== 'rotate' || session.pointerId !== pointerId) return;
    const center = projectWorldPoint(session.startContactPoint, camera, renderer.domElement);
    const currentAngle = Math.atan2(point.y - center.y, point.x - center.x);
    let delta = currentAngle - session.lastPointerAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    session.accumulatedAngle -= delta;
    session.lastPointerAngle = currentAngle;
    session.candidateTwist = session.startTwist
      + Math.round(session.accumulatedAngle / ROTATION_STEP_RADIANS) * ROTATION_STEP_RADIANS;
    session.candidateRotation.copy(orientationFromNormal(session.startNormal, session.candidateTwist));
    session.requestedScreenPoint = point;
    session.candidateScreenPoint = point;
    applyShadowPose(session);
    notifyInteraction();
    render();
  }

  /** Applica l'orientamento finale solo se diverso e valido, poi libera la sessione di drag. */
  function commitRotationDrag(pointerId: number): SceneActionResult {
    const startedAt = performance.now();
    const session = dragSession;
    const instance = selectedInstance();
    if (!session || session.kind !== 'rotate' || session.pointerId !== pointerId || !instance) {
      return result('not-available', 'Nessuna anteprima rotazione attiva.');
    }
    let outcome: SceneActionResult;
    if (Math.abs(session.candidateTwist - session.startTwist) < 1e-8) {
      outcome = result('cancelled', 'Nessuna variazione di rotazione.', 'no-change');
    } else {
      const validation = validatePose(instance, session.candidatePosition, session.candidateRotation, session.candidateNormal);
      if (validation.valid) {
        physics.setKinematicTransform(instance.physics, session.candidatePosition, session.candidateRotation);
        instance.twistRadians = session.candidateTwist;
        physics.synchronizeRendering();
        commitMutation();
        outcome = result('committed', 'Rotazione applicata.');
      } else {
        const failure = poseFailure(validation.blocker);
        outcome = result('invalid-endpoint', `${failure.message} Rotazione annullata.`, failure.reason);
      }
    }
    finishDragSession();
    render();
    if (performanceActive) endpointDurations.push(performance.now() - startedAt);
    return outcome;
  }

  /** Fotografa la posa iniziale e crea una shadow con candidati indipendenti dal corpo fisico. */
  function createDragSession(
    kind: 'move' | 'rotate',
    instance: HoldSceneInstance,
    point: ViewportPoint,
    pointerId: number,
    moveDirection: MoveDirection | 'free' | null,
    screenAxis: Vector2 | null,
  ): TransformDragSession {
    const translation = instance.physics.body.translation();
    const rotation = instance.physics.body.rotation();
    const shadow = createShadow(instance.object);
    previewGroup.add(shadow);
    const position = new Vector3(translation.x, translation.y, translation.z);
    const quaternion = new Quaternion(rotation.x, rotation.y, rotation.z, rotation.w);
    shadow.position.copy(position);
    shadow.quaternion.copy(quaternion);
    const contactScreen = projectWorldPoint(instance.contactPoint!, camera, renderer.domElement);
    const centerAngle = Math.atan2(point.y - contactScreen.y, point.x - contactScreen.x);
    return {
      kind,
      pointerId,
      holdId: instance.id,
      startPosition: position,
      startRotation: quaternion,
      startContactPoint: instance.contactPoint!.clone(),
      startNormal: instance.currentNormal.clone(),
      startTwist: instance.twistRadians,
      startScreenPoint: contactScreen,
      pointerStartPoint: point,
      moveDirection,
      screenAxis,
      shadow,
      previousOrbitEnabled: controls.enabled,
      lastPointerAngle: centerAngle,
      accumulatedAngle: 0,
      candidatePosition: position.clone(),
      candidateRotation: quaternion.clone(),
      candidateNormal: instance.currentNormal.clone(),
      candidateFeatureId: instance.contactFeatureId ?? Number.MAX_SAFE_INTEGER,
      candidateEndpointAvailable: true,
      candidateTwist: instance.twistRadians,
      candidateScreenPoint: contactScreen,
      requestedScreenPoint: point,
    };
  }

  /** Crea una sola shadow gialla per visualizzare il possibile aggancio. */
  function ensureTargetingShadow(instance: HoldSceneInstance): void {
    if (targetingShadow) return;
    targetingShadow = createShadow(instance.object, 0xffd436);
    targetingShadow.name = `${instance.object.name}:attach-shadow`;
    previewGroup.add(targetingShadow);
  }

  /** Scollega e libera l'anteprima di aggancio, se presente. */
  function disposeTargetingShadow(): void {
    if (!targetingShadow) return;
    const shadow = targetingShadow;
    targetingShadow = null;
    disposeShadow(shadow);
  }

  /** Copia il candidato sulla sola shadow, lasciando invariata l'istanza reale. */
  function applyShadowPose(session: TransformDragSession): void {
    session.shadow.position.copy(session.candidatePosition);
    session.shadow.quaternion.copy(session.candidateRotation);
    session.shadow.updateMatrix();
  }

  /** Libera la shadow, ripristina l'orbita precedente e applica il resize eventualmente rinviato. */
  function finishDragSession(): void {
    if (!dragSession) return;
    const session = dragSession;
    dragSession = null;
    controls.enabled = session.previousOrbitEnabled;
    disposeShadow(session.shadow);
    if (resizePending) resize();
    notifyInteraction();
  }

  /** Annulla frame e cattura pendenti, quindi chiude il drag senza applicare il candidato. */
  function cancelTransformDrag(): void {
    cancelFreeMoveFrame();
    if (freeMovePointer) {
      const pointer = freeMovePointer;
      freeMovePointer = null;
      if (renderer.domElement.hasPointerCapture(pointer.id)) {
        renderer.domElement.releasePointerCapture(pointer.id);
      }
    }
    if (dragSession) {
      finishDragSession();
      lastActionResult = result('cancelled', 'Operazione annullata.');
      render();
    }
  }

  /** Elimina gli aggiornamenti liberi non ancora consumati dal frame. */
  function cancelFreeMoveFrame(): void {
    if (freeMoveFrame !== null) cancelAnimationFrame(freeMoveFrame);
    freeMoveFrame = null;
    pendingFreeMove = null;
  }

  /** Invalida puntatore, feedback e shadow quando termina il targeting. */
  function clearTarget(): void {
    if (targetFrame !== null) cancelAnimationFrame(targetFrame);
    if (targetResetTimer !== null) clearTimeout(targetResetTimer);
    targetFrame = null;
    targetResetTimer = null;
    pendingTargetPoint = null;
    targetPreview = null;
    targetInvalidUntil = 0;
    disposeTargetingShadow();
  }

  /** Converte pixel della viewport in un raycast fisico con normale rivolta verso la camera. */
  function raycastWallAt(point: ViewportPoint): { point: Vector3; normal: Vector3; distance: number; featureId: number } | null {
    const bounds = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new Vector2(
      (point.x / bounds.width) * 2 - 1,
      -(point.y / bounds.height) * 2 + 1,
    ), camera);
    const hit = physics.castRayToWall(raycaster.ray.origin, raycaster.ray.direction, camera.far);
    if (!hit) return null;
    const normal = new Vector3(hit.normal.x, hit.normal.y, hit.normal.z);
    if (normal.dot(raycaster.ray.direction) > 0) normal.negate();
    return { point: new Vector3(hit.point.x, hit.point.y, hit.point.z), normal, distance: hit.distance, featureId: hit.featureId };
  }


  /** Proietta il footprint orientato della presa e ne limita il diametro per il bersaglio UI. */
  function targetDiameterPx(instance: HoldSceneInstance, wallPoint: Vector3, normal: Vector3): number {
    const rotation = orientationFromNormal(normal, instance.twistRadians);
    const projected = instance.baseFootprint.map((local) => local.clone()
      .applyQuaternion(rotation)
      .add(wallPoint)
      .project(camera));
    const xs = projected.map((point) => (point.x + 1) * renderer.domElement.clientWidth / 2);
    const ys = projected.map((point) => (1 - point.y) * renderer.domElement.clientHeight / 2);
    return clampTargetDiameter(Math.max(
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    ));
  }

  /** Stima rapporto degli assi e inclinazione dell'ellisse proiettando due tangenti alla parete. */
  function targetEllipse(instance: HoldSceneInstance, wallPoint: Vector3, normal: Vector3): {
    ratio: number;
    rotation: number;
  } {
    const tangentA = projectAxisOnTangent(new Vector3(1, 0, 0), normal, new Vector3(0, 1, 0));
    const tangentB = new Vector3().crossVectors(normal, tangentA).normalize();
    const radius = instance.baseDiameterMeters / 2;
    const center = projectWorldPoint(wallPoint, camera, renderer.domElement);
    const a = projectWorldPoint(wallPoint.clone().addScaledVector(tangentA, radius), camera, renderer.domElement);
    const b = projectWorldPoint(wallPoint.clone().addScaledVector(tangentB, radius), camera, renderer.domElement);
    const lengthA = Math.hypot(a.x - center.x, a.y - center.y);
    const lengthB = Math.hypot(b.x - center.x, b.y - center.y);
    const major = Math.max(lengthA, lengthB, 1e-6);
    const minor = Math.max(Math.min(lengthA, lengthB), 1);
    const endpoint = lengthA >= lengthB ? a : b;
    return { ratio: Math.min(1, minor / major), rotation: Math.atan2(endpoint.y - center.y, endpoint.x - center.x) };
  }

  /** Stima il footprint da hit periferici quando il centro del target cade in un foro. */
  function estimateTargetDiameterWithoutCenter(instance: HoldSceneInstance, point: ViewportPoint): number {
    for (const diameter of [160, 128, 96, 64, 48]) {
      for (const sample of targetSamples.slice(1)) {
        const hit = raycastWallAt({
          x: point.x + sample.x * diameter / 2,
          y: point.y + sample.y * diameter / 2,
        });
        if (hit) return targetDiameterPx(instance, hit.point, hit.normal);
      }
    }
    return 48;
  }

  /** Distingue una collisione identificata da un arresto numerico conservativo e ne espone la diagnostica. */
  function pathResult(path: PosePathValidation, diagnostic = physics.lastPoseDiagnostic): SceneActionResult {
    physics.lastPoseDiagnostic = diagnostic;
    if (path.unresolved || !path.blocker) return result('blocked', 'Movimento arrestato: impossibile verificare un tratto del percorso.', 'path-unresolved');
    return result('blocked', path.blocker === 'wall'
      ? 'Movimento arrestato al contatto con la parete.'
      : 'Movimento arrestato al contatto con un\'altra presa.',
    path.blocker === 'wall' ? 'wall-collision' : 'hold-collision');
  }

  /** Delega la verifica fisica contando le query endpoint per la diagnostica della scena. */
  function validatePose(
    instance: HoldSceneInstance,
    translation: RAPIER.Vector,
    rotation: RAPIER.Rotation,
    outwardNormal?: RAPIER.Vector,
  ) {
    poseValidationCount += 1;
    return physics.validatePose(instance.physics, translation, rotation, outwardNormal);
  }

  /**
   * Colloca lo spawn nel campo visivo: parte dal punto di parete al centro dello schermo (o dal
   * riferimento frontale se il raggio non colpisce nulla), arretra verso la camera e orienta la
   * griglia dei candidati sul piano perpendicolare alla direzione di vista.
   */
  function computeViewSpawn(colliderVertices: readonly number[]): {
    center: Vector3; right: Vector3; up: Vector3; offsets: readonly Vector2[];
  } {
    camera.updateMatrixWorld(true);
    const forward = camera.getWorldDirection(new Vector3());
    const hit = physics.castRayToWall(camera.position, forward, camera.far);
    const anchor = hit ? new Vector3().copy(hit.point) : frontReference.clone();
    const towardCamera = camera.position.clone().sub(anchor);
    const cameraDistance = towardCamera.length();
    let holdRadius = 0;
    for (let index = 0; index < colliderVertices.length; index += 3) {
      holdRadius = Math.max(holdRadius, Math.hypot(colliderVertices[index], colliderVertices[index + 1], colliderVertices[index + 2]));
    }
    const backoff = computeSpawnBackoff(cameraDistance, holdRadius);
    const center = anchor.addScaledVector(towardCamera.divideScalar(Math.max(cameraDistance, 1e-9)), backoff);
    const visibleHalfHeight = center.distanceTo(camera.position) * Math.tan(MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
    return {
      center,
      right: new Vector3().setFromMatrixColumn(camera.matrixWorld, 0),
      up: new Vector3().setFromMatrixColumn(camera.matrixWorld, 1),
      offsets: createViewSpawnOffsets(visibleHalfHeight * camera.aspect, visibleHalfHeight),
    };
  }

  /** Condivide il download del collider e rimuove dalla cache le richieste fallite. */
  function loadCollider(url: string): Promise<HoldColliderDocument> {
    let pending = colliderDocuments.get(url);
    if (!pending) {
      pending = fetchHoldCollider(url).catch((error) => {
        colliderDocuments.delete(url);
        throw error;
      });
      colliderDocuments.set(url, pending);
    }
    return pending;
  }

  /**
   * Carica modello e collider e applica i controlli di conformita dell'asset (pivot, dimensioni, hull),
   * senza correzioni automatiche. In caso di errore rilascia il modello gia acquisito.
   */
  async function loadHoldAssets(hold: HoldManifest): Promise<LoadedHoldAssets> {
    if (!hold.colliderUrl || hold.colliderStatus !== 'Ready') {
      throw new Error('Il collider della presa non e ancora disponibile.');
    }
    const colliderUrl = hold.colliderUrl;
    const model = await loadHoldModel(hold);
    try {
      if (disposed || failed) throw new Error('La scena non e disponibile.');
      const colliderDocument = await loadCollider(colliderUrl);
      if (disposed || failed) throw new Error('La scena non e disponibile.');
      // Grafica e fisica devono derivare dallo stesso GLB: un modello diverso (es. copia vecchia in cache)
      // non entra in scena. Senza crypto.subtle la verifica e saltata e segnalata una sola volta.
      if (assertModelMatchesCollider(model, colliderDocument.sourceHash) === 'unverifiable' && takeUnverifiableNotice()) {
        reportSafely(new AppError(UNVERIFIABLE_MODEL_MESSAGE, { category: 'Configuration', context: { event: 'model-fingerprint-unavailable' } }));
      }
      // Nessuna correzione automatica: pivot fuori dal retro o scala non plausibile bloccano l'inserimento.
      assertPlausibleHoldCollider(colliderDocument.vertices);
      const baseFootprint = computeBaseFootprint(colliderDocument.vertices);
      const baseDiameterMeters = computeBaseDiameter(baseFootprint);
      const collider = RAPIER.ColliderDesc.convexMesh(
        new Float32Array(colliderDocument.vertices),
        new Uint32Array(colliderDocument.indices),
      );
      if (!collider) {
        throw new Error('Il collider della presa non e valido.');
      }
      return {
        model,
        vertices: colliderDocument.vertices,
        indices: colliderDocument.indices,
        collider,
        baseFootprint,
        baseDiameterMeters,
      };
    } catch (error) {
      model.dispose();
      throw error;
    }
  }

  /** Inoltra al reporter della scena un errore non bloccante, senza propagare guasti del reporter. */
  function reportSafely(error: unknown): void {
    try { onError?.(error); } catch { /* Evita errori globali dal reporter. */ }
  }

  /**
   * Nei caricamenti di gruppo (ripristino, ombre) le prese non caricabili finiscono fra le saltate;
   * la non corrispondenza fra modello e collider viene anche segnalata con il suo messaggio esplicativo.
   */
  function reportSkippedAssetError(error: unknown): void {
    if (error instanceof AppError && error.context.event === 'model-collider-mismatch') reportSafely(error);
  }

  /** Notifica un osservatore isolandone gli errori, che restano segnalati senza bloccare la scena. */
  function notifySafely<T>(listener: (value: T) => void, value: T): void {
    try { listener(value); }
    catch (error) {
      try { onError?.(error); } catch { /* Evita errori globali dal reporter. */ }
    }
  }

  /** Registra una mutazione confermata: contatore, conflitti con le ombre e osservatori. */
  function commitMutation(): void {
    changeCounter += 1;
    refreshGhostConflicts();
    updateDebugState();
    for (const listener of [...changeListeners]) notifySafely(listener, changeCounter);
  }

  /** Hull delle prese della via nella posa fisica confermata, detached incluse. */
  function routeHulls(): PosedHull[] {
    const hulls: PosedHull[] = [];
    for (const instance of holdInstances.values()) {
      const shape = physics.normalizedHoldShape(instance.physics);
      if (!shape) continue;
      hulls.push({
        holdId: instance.id,
        shape,
        radius: physics.holdRadius(instance.physics),
        translation: instance.physics.body.translation(),
        rotation: instance.physics.body.rotation(),
      });
    }
    return hulls;
  }

  /**
   * Ricalcola i conflitti presa-ombra (anche a ombre nascoste) e colora di rosso le ombre coinvolte.
   * Chiamato solo dopo mutazioni confermate, ripristino e caricamento ombre, mai durante pointermove.
   */
  function refreshGhostConflicts(): void {
    const next = ghosts.length === 0 || holdInstances.size === 0
      ? [] : findGhostConflicts(routeHulls(), ghosts.map((ghost) => ghost.hull));
    const conflicting = new Set(next.map((conflict) => ghostKey(conflict.ghostRouteId, conflict.ghostHoldId)));
    for (const ghost of ghosts) {
      const isConflicting = conflicting.has(ghost.key);
      if (ghost.conflicting === isConflicting) continue;
      ghost.conflicting = isConflicting;
      applyGhostMaterial(ghost);
    }
    conflictingHoldIds = new Set(next.map((conflict) => conflict.holdId));
    refreshAllHoldAppearances();
    if (sameGhostConflicts(currentGhostConflicts, next)) return;
    currentGhostConflicts = Object.freeze(next);
    updateDebugState();
    for (const listener of [...ghostConflictListeners]) notifySafely(listener, currentGhostConflicts);
  }

  /**
   * Materiale dell'ombra: rosso se compenetra la via, salvo durante il confronto fra revisioni,
   * dove il rosso indica soltanto le prese non presenti nella revisione a confronto.
   */
  function applyGhostMaterial(ghost: GhostSceneInstance): void {
    const red = ghost.conflicting && !comparisonActive;
    ghost.meshes.forEach((mesh) => {
      mesh.material = red ? ghostConflictMaterial : ghostMaterial;
      mesh.renderOrder = red ? GHOST_CONFLICT_RENDER_ORDER : 0;
    });
  }

  /** Crea l'ombra grafica e il relativo hull esterno al mondo, con materiale neutro condiviso. */
  function createGhost(route: GhostRoute, placement: ParsedHoldPlacement, assets: LoadedHoldAssets): GhostSceneInstance {
    const object = assets.model.createInstance();
    const key = ghostKey(route.routeId, placement.holdId);
    object.name = `ghost:${key}`;
    const meshes: Mesh[] = [];
    object.traverse((child) => {
      // Nessun identificativo di presa: l'ombra non deve mai risolversi in una selezione.
      delete child.userData.holdModelId;
      child.userData.routeGhost = true;
      if (!(child instanceof Mesh)) return;
      child.material = ghostMaterial;
      child.castShadow = false;
      child.receiveShadow = false;
      meshes.push(child);
    });
    object.position.copy(placement.position);
    object.quaternion.copy(placement.rotation);
    object.updateMatrixWorld(true);
    let radius = 0;
    for (let index = 0; index < assets.vertices.length; index += 3) {
      radius = Math.max(radius, Math.hypot(assets.vertices[index], assets.vertices[index + 1], assets.vertices[index + 2]));
    }
    return {
      key,
      model: assets.model,
      object,
      meshes,
      worldCenter: new Box3().setFromObject(object).getCenter(new Vector3()),
      conflicting: false,
      hull: {
        holdId: placement.holdId,
        routeId: route.routeId,
        routeName: route.routeName,
        shape: scaledConvexShape(RAPIER, assets.vertices, assets.indices),
        radius,
        translation: { x: placement.position.x, y: placement.position.y, z: placement.position.z },
        rotation: { x: placement.rotation.x, y: placement.rotation.y, z: placement.rotation.z, w: placement.rotation.w },
      },
    };
  }

  /** Crea la copia grafica di una presa di un'altra revisione con il materiale colorato della revisione. */
  function createRevisionOverlay(
    revision: RevisionOverlay,
    placement: ParsedHoldPlacement,
    assets: LoadedHoldAssets,
    material: MeshStandardMaterial,
  ): RevisionOverlayInstance {
    const object = assets.model.createInstance();
    object.name = `revision:${revision.revision}/${placement.holdId}`;
    object.traverse((child) => {
      // Nessun identificativo di presa: la copia non deve mai risolversi in una selezione.
      delete child.userData.holdModelId;
      child.userData.revisionOverlay = true;
      if (!(child instanceof Mesh)) return;
      child.material = material;
      child.castShadow = false;
      child.receiveShadow = false;
    });
    object.position.copy(placement.position);
    object.quaternion.copy(placement.rotation);
    object.updateMatrixWorld(true);
    return { revision: revision.revision, holdId: placement.holdId, color: revision.color, model: assets.model, object };
  }

  /** Rimuove le prese delle revisioni a confronto e rilascia modelli e materiali per revisione. */
  function releaseRevisionOverlays(): void {
    for (const overlay of revisionOverlays) {
      for (const release of [() => overlay.object.removeFromParent(), () => overlay.model.dispose()]) {
        try { release(); } catch { /* Completa il rilascio delle altre prese. */ }
      }
    }
    revisionMaterials.forEach((material) => material.dispose());
    revisionOverlays = [];
    revisionMaterials = [];
  }

  /** Scollega le ombre e rilascia i riferimenti ai modelli; i materiali condivisi restano alla scena. */
  function releaseGhosts(list: readonly GhostSceneInstance[]): void {
    for (const ghost of list) {
      for (const release of [() => ghost.object.removeFromParent(), () => ghost.model.dispose()]) {
        try { release(); } catch { /* Completa il rilascio delle altre ombre. */ }
      }
    }
  }

  /** Applica camera e target salvati mantenendo i limiti di zoom calcolati sulla parete. */
  function applyCameraPlacement(placement: { position: Vector3; target: Vector3 }): void {
    camera.position.copy(placement.position);
    controls.target.copy(placement.target);
    camera.lookAt(placement.target);
    controls.update();
    camera.updateMatrixWorld(true);
  }

  /** Crea un'istanza della via direttamente nella posa salvata, senza spawn ne validazione. */
  function restoreInstance(placement: ParsedHoldPlacement, assets: LoadedHoldAssets): void {
    let stagedObject: Group | undefined;
    let stagedPhysics: KinematicPhysicsObject | undefined;
    let stagedUnbind: (() => void) | undefined;
    try {
      const object = assets.model.createInstance();
      stagedObject = object;
      object.traverse((child) => { child.userData.holdModelId = placement.holdId; });
      const physicsObject = physics.createKinematicObject(assets.collider, placement.position, placement.rotation);
      stagedPhysics = physicsObject;
      object.position.copy(placement.position);
      object.quaternion.copy(placement.rotation);
      object.updateMatrix();
      scene.add(object);
      stagedUnbind = physics.bindRenderingObject(physicsObject.body, object);
      physics.synchronizeRendering();
      const pickPointLocal = object.worldToLocal(findPickPointWorld(object, camera).clone());
      holdInstances.set(placement.holdId, {
        id: placement.holdId,
        model: assets.model,
        object,
        physics: physicsObject,
        unbind: stagedUnbind,
        originalMaterials: captureMaterials(object),
        highlightedMaterials: new Map(),
        appearance: ORIGINAL_APPEARANCE,
        physicalState: placement.physicalState,
        attachmentNormal: placement.attachmentNormal?.clone() ?? null,
        currentNormal: placement.currentNormal.clone(),
        // Come in addHold: orientamento di nascita, ripristinato dallo sgancio.
        initialRotation: new Quaternion(),
        intersectsAtSpawn: false,
        pickPointLocal,
        spawnOffset: new Vector2(),
        spawnCandidateIndex: -1,
        contactPoint: placement.contactPoint?.clone() ?? null,
        contactFeatureId: placement.contactFeatureId,
        twistRadians: placement.twistRadians,
        baseDiameterMeters: assets.baseDiameterMeters,
        baseFootprint: assets.baseFootprint,
      });
    } catch (error) {
      holdInstances.delete(placement.holdId);
      for (const release of [
        () => stagedUnbind?.(),
        () => !disposed && stagedPhysics && physics.removeKinematicObject(stagedPhysics),
        () => stagedObject?.removeFromParent(),
        () => assets.model.dispose(),
      ]) {
        try { release(); } catch { /* Conserva l'errore originale e completa il rollback. */ }
      }
      throw error;
    }
  }

  const controller: WallSceneController = {
    dispose,
    /** Inserisce la presa con rollback di modello, binding e corpo fisico. */
    addHold: async (hold) => {
      if (disposed || failed) throw new Error('La scena non e disponibile.');
      if (readOnly) throw new Error('La via e aperta in sola lettura.');
      if (restoring) throw new Error('Ripristino della via in corso.');
      if (holdInstances.has(hold.id) || pendingHolds.has(hold.id)) {
        throw new Error('La presa e gia presente nella scena.');
      }
      if (!hold.colliderUrl || hold.colliderStatus !== 'Ready') {
        throw new Error('Il collider della presa non e ancora disponibile.');
      }

      pendingHolds.add(hold.id);
      let model: HoldModelResource | undefined;
      let stagedObject: Group | undefined;
      let stagedPhysics: KinematicPhysicsObject | undefined;
      let stagedUnbind: (() => void) | undefined;
      const previousSelection = selectedHoldId;
      try {
        const assets = await loadHoldAssets(hold);
        model = assets.model;
        const { baseFootprint, baseDiameterMeters, collider } = assets;

        const object = model.createInstance();
        stagedObject = object;
        object.traverse((child) => { child.userData.holdModelId = hold.id; });
        const initialNormal = new Vector3(0, 0, 1);
        const viewSpawn = computeViewSpawn(assets.vertices);
        const physicsObject = physics.createKinematicObject(
          collider,
          viewSpawn.center,
          new Quaternion(),
        );
        stagedPhysics = physicsObject;
        let insertionPosition: Vector3 | undefined;
        /** Cerca nella griglia indicata il primo candidato che non interseca parete o altre prese. */
        const findFreeSpawn = (center: Vector3, right: Vector3, up: Vector3, offsets: readonly Vector2[]) =>
          findFirstAvailableSpawnCooperatively(offsets, (candidateOffset) => {
            if (disposed || failed) throw new Error('La scena non e disponibile.');
            const candidate = center.clone().addScaledVector(right, candidateOffset.x).addScaledVector(up, candidateOffset.y);
            physics.setKinematicTransform(physicsObject, candidate, physicsObject.body.rotation());
            if (!physics.hasIntersections(physicsObject)) {
              insertionPosition = candidate;
              return true;
            }
            return false;
          });
        // Prima l'area inquadrata; se e tutta occupata resta la griglia storica a 2 m dal fronte parete.
        const spawnResult = await findFreeSpawn(viewSpawn.center, viewSpawn.right, viewSpawn.up, viewSpawn.offsets)
          ?? await findFreeSpawn(
            frontReference.clone().addScaledVector(initialNormal, 2),
            new Vector3(1, 0, 0), new Vector3(0, 1, 0), spawnCandidates,
          );
        if (disposed || failed) throw new Error('La scena non e disponibile.');
        if (!insertionPosition || !spawnResult) {
          throw new Error('Nessuna posizione iniziale libera disponibile.');
        }
        object.position.copy(insertionPosition);
        object.updateMatrix();
        scene.add(object);
        const unbind = physics.bindRenderingObject(physicsObject.body, object);
        stagedUnbind = unbind;
        const intersectsAtSpawn = false;
        const pickPointWorld = findPickPointWorld(object, camera);
        const pickPointLocal = object.worldToLocal(pickPointWorld.clone());
        holdInstances.set(hold.id, {
          id: hold.id,
          model,
          object,
          physics: physicsObject,
          unbind,
          originalMaterials: captureMaterials(object),
          highlightedMaterials: new Map(),
          appearance: ORIGINAL_APPEARANCE,
          physicalState: 'detached',
          attachmentNormal: null,
          currentNormal: initialNormal,
          initialRotation: object.quaternion.clone(),
          intersectsAtSpawn,
          pickPointLocal,
          spawnOffset: spawnResult.candidate,
          spawnCandidateIndex: spawnResult.index,
          contactPoint: null,
          contactFeatureId: null,
          twistRadians: 0,
          baseDiameterMeters,
          baseFootprint,
        });
        setSelection(hold.id);
        physics.step();
        render();
      } catch (error) {
        const staged = holdInstances.get(hold.id);
        holdInstances.delete(hold.id);
        if (selectedHoldId === hold.id) selectedHoldId = previousSelection && holdInstances.has(previousSelection) ? previousSelection : null;
        for (const release of [
          () => staged && setHoldAppearance(staged, ORIGINAL_APPEARANCE),
          () => stagedUnbind?.(),
          () => !disposed && stagedPhysics && physics.removeKinematicObject(stagedPhysics),
          () => stagedObject?.removeFromParent(),
          () => model?.dispose(),
          () => { const selected = selectedInstance(); if (selected) refreshHoldAppearance(selected); },
        ]) {
          try { release(); } catch { /* Conserva l'errore originale e completa il rollback. */ }
        }
        throw error;
      } finally {
        pendingHolds.delete(hold.id);
      }
      // Fuori dal rollback: un osservatore guasto non deve annullare un inserimento riuscito.
      commitMutation();
    },
    removeHold: (id) => {
      const instance = holdInstances.get(id);
      if (!instance || readOnly) {
        return false;
      }
      if (selectedHoldId === id) {
        disposeTargetingShadow();
        cancelTransformDrag();
        setSelection(null);
      }
      instance.unbind();
      setHoldAppearance(instance, ORIGINAL_APPEARANCE);
      physics.removeKinematicObject(instance.physics);
      instance.object.removeFromParent();
      instance.model.dispose();
      holdInstances.delete(id);
      commitMutation();
      render();
      return true;
    },
    hasHold: (id) => holdInstances.has(id),
    selectedHoldId: () => selectedHoldId,
    clearSelection: () => setSelection(null),
    interactionSnapshot: getInteractionSnapshot,
    onInteractionChange: (listener) => {
      if (!failed && !disposed) interactionListeners.add(listener);
      listener(getInteractionSnapshot());
      return () => interactionListeners.delete(listener);
    },
    beginAttachTargeting: () => {
      const instance = selectedInstance();
      if (!instance || instance.physicalState !== 'detached') return result('not-available', 'Aggancio non disponibile.');
      setMode('attach-targeting');
      clearTarget();
      notifyInteraction();
      return result('applied', 'Seleziona un punto sulla parete.');
    },
    updateAttachTarget,
    commitAttachTarget,
    detachSelected,
    beginMoving: () => {
      const instance = selectedInstance();
      if (!instance || instance.physicalState !== 'attached') return result('not-available', 'Movimento non disponibile.');
      setMode('moving');
      targetPreview = null;
      notifyInteraction();
      return result('applied', 'Modalità spostamento attiva.');
    },
    moveSelected,
    beginMoveDrag,
    updateMoveDrag,
    commitMoveDrag,
    beginRotating: () => {
      const instance = selectedInstance();
      if (!instance || instance.physicalState !== 'attached') return result('not-available', 'Rotazione non disponibile.');
      setMode('rotating');
      targetPreview = null;
      notifyInteraction();
      return result('applied', 'Modalità rotazione attiva.');
    },
    rotateSelected,
    beginRotationDrag,
    updateRotationDrag,
    commitRotationDrag,
    cancelTransformDrag,
    cancelInteraction: () => {
      clearTarget();
      const hadDrag = dragSession !== null;
      cancelTransformDrag();
      setMode('idle');
      targetPreview = null;
      targetInvalidUntil = 0;
      if (!hadDrag) controls.enabled = true;
      notifyInteraction();
      render();
    },
    setOrbitEnabled: (enabled) => {
      controls.enabled = enabled;
      updateDebugState();
    },
    generateGuideImage: async () => {
      if (disposed || failed) throw new Error('La scena non e disponibile.');
      if (exporting) throw new Error('Esportazione gia in corso.');
      if (dragSession) throw new Error('Termina il trascinamento prima di generare l’immagine.');
      const previewVisible = previewGroup.visible;
      const ghostsVisible = ghostGroup.visible;
      previewGroup.visible = false;
      // Ombre delle altre vie e revisioni a confronto sono un riferimento di lavoro, mai parte della guida esportata.
      ghostGroup.visible = false;
      revisionGroup.visible = false;
      exporting = true;
      // Selezione ed evidenza dei conflitti non entrano mai nell'immagine: aspetto originale.
      refreshAllHoldAppearances();
      try {
        notifyInteraction();
        const result = await generateGuideImage(
          scene,
          camera,
          renderer,
          Math.max(container.clientWidth, 1),
          Math.max(container.clientHeight, 1),
        );
        lastExportCamera = result.camera;
        lastExportDimensions = [result.width, result.height];
        return result;
      } finally {
        exporting = false;
        previewGroup.visible = previewVisible;
        ghostGroup.visible = ghostsVisible;
        revisionGroup.visible = true;
        if (!disposed) refreshAllHoldAppearances();
        notifyInteraction();
        render();
      }
    },
    exportState: () => {
      if (disposed || failed) throw new Error('La scena non e disponibile.');
      const cameraPlacement: CameraPlacement = {
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: [controls.target.x, controls.target.y, controls.target.z],
      };
      // Pose dei corpi fisici: un drag in anteprima non modifica mai lo stato esportato.
      const holds = [...holdInstances.values()].map((instance) => toHoldPlacement(instance.id, {
        physicalState: instance.physicalState,
        position: instance.physics.body.translation(),
        rotation: instance.physics.body.rotation(),
        attachmentNormal: instance.attachmentNormal,
        contactPoint: instance.contactPoint,
        contactFeatureId: instance.contactFeatureId,
        twistRadians: instance.twistRadians,
      }));
      return { camera: cameraPlacement, holds };
    },
    restoreState: async (state, manifest) => {
      if (disposed || failed) throw new Error('La scena non e disponibile.');
      if (restoring) throw new Error('Ripristino della via gia in corso.');
      if (holdInstances.size > 0 || pendingHolds.size > 0) {
        throw new Error('Il ripristino richiede una scena senza prese.');
      }
      if (!state || !Array.isArray(state.holds)) throw new Error('Lo stato della via non e valido.');
      restoring = true;
      updateDebugState();
      const definitions = new Map(manifest.map((definition) => [definition.id, definition]));
      const restored: string[] = [];
      const skipped: string[] = [];
      try {
        const cameraPlacement = parseCameraPlacement(state.camera);
        if (cameraPlacement) applyCameraPlacement(cameraPlacement);
        const seen = new Set<string>();
        const entries = state.holds.map((placement) => {
          const parsed = parseHoldPlacement(placement);
          const definition = parsed ? definitions.get(parsed.holdId) : undefined;
          const holdId = typeof placement?.holdId === 'string' ? placement.holdId : String(placement?.holdId);
          // Una sola istanza per modello: i duplicati successivi non sono ripristinabili.
          const usable = parsed && definition && !seen.has(parsed.holdId)
            && definition.colliderUrl && definition.colliderStatus === 'Ready';
          if (parsed) seen.add(parsed.holdId);
          return { holdId, parsed: usable ? parsed : null, definition: usable ? definition : undefined };
        });
        // Caricamenti in parallelo; la creazione segue l'ordine salvato.
        const loaded = await Promise.all(entries.map(async (entry) => {
          if (!entry.parsed || !entry.definition) return null;
          try { return await loadHoldAssets(entry.definition); }
          catch (error) { reportSkippedAssetError(error); return null; }
        }));
        if (disposed || failed) {
          loaded.forEach((assets) => assets?.model.dispose());
          throw new Error('La scena non e disponibile.');
        }
        entries.forEach((entry, index) => {
          const assets = loaded[index];
          if (!entry.parsed || !assets) {
            skipped.push(entry.holdId);
            return;
          }
          try {
            restoreInstance(entry.parsed, assets);
            restored.push(entry.holdId);
          } catch {
            skipped.push(entry.holdId);
          }
        });
        if (holdInstances.size > 0) physics.step();
      } finally {
        restoring = false;
      }
      // Il ripristino non e una modifica: changeCount resta invariato, i conflitti si aggiornano.
      refreshGhostConflicts();
      notifyInteraction();
      render();
      return { restored, skipped };
    },
    setReadOnly: (value) => {
      readOnly = value;
      if (readOnly) {
        clearTarget();
        cancelTransformDrag();
        setSelection(null);
        setMode('idle');
        targetPreview = null;
      }
      notifyInteraction();
      render();
    },
    changeCount: () => changeCounter,
    onChange: (listener) => {
      if (!failed && !disposed) changeListeners.add(listener);
      listener(changeCounter);
      return () => changeListeners.delete(listener);
    },
    generateRoutePreview: async () => {
      if (disposed || failed) throw new Error('La scena non e disponibile.');
      if (exporting) throw new Error('Esportazione gia in corso.');
      const holdBounds = new Box3();
      for (const instance of holdInstances.values()) holdBounds.expandByObject(instance.object);
      const framing = computeRoutePreviewFraming(holdBounds.isEmpty() ? null : holdBounds, wall.bounds, camera.fov);
      const previewCamera = new PerspectiveCamera(framing.fov, framing.aspect, framing.near, framing.far);
      previewCamera.position.fromArray(framing.position);
      previewCamera.up.set(0, 1, 0);
      previewCamera.lookAt(new Vector3().fromArray(framing.target));
      previewCamera.updateProjectionMatrix();
      previewCamera.updateMatrixWorld(true);
      const previewVisible = previewGroup.visible;
      const ghostsVisible = ghostGroup.visible;
      previewGroup.visible = false;
      ghostGroup.visible = false;
      revisionGroup.visible = false;
      exporting = true;
      refreshAllHoldAppearances();
      try {
        notifyInteraction();
        const blob = await renderSceneToJpeg(
          scene, previewCamera, renderer,
          { width: ROUTE_PREVIEW_WIDTH, height: ROUTE_PREVIEW_HEIGHT },
          ROUTE_PREVIEW_JPEG_QUALITY,
        );
        lastRoutePreviewCamera = { position: [...framing.position], target: [...framing.target] };
        return blob;
      } finally {
        exporting = false;
        previewGroup.visible = previewVisible;
        ghostGroup.visible = ghostsVisible;
        revisionGroup.visible = true;
        if (!disposed) refreshAllHoldAppearances();
        notifyInteraction();
        render();
      }
    },
    setGhostRoutes: async (routes, manifest) => {
      if (disposed || failed) throw new Error('La scena non e disponibile.');
      const generation = ++ghostGeneration;
      const skipped: GhostSkippedHold[] = [];
      const jobs: Array<{ route: GhostRoute; placement: ParsedHoldPlacement; definition: HoldManifest }> = [];
      for (const route of routes) {
        const definitions = new Map((route.manifest ?? manifest).map((definition) => [definition.id, definition]));
        for (const placement of route.holds) {
          const parsed = parseHoldPlacement(placement);
          const definition = parsed ? definitions.get(parsed.holdId) : undefined;
          if (!parsed || !definition || !definition.colliderUrl || definition.colliderStatus !== 'Ready') {
            skipped.push({ routeId: route.routeId, routeName: route.routeName, holdId: String(placement?.holdId) });
            continue;
          }
          jobs.push({ route, placement: parsed, definition });
        }
      }
      const loaded = await Promise.all(jobs.map(async (job) => {
        try { return await loadHoldAssets(job.definition); }
        catch (error) { reportSkippedAssetError(error); return null; }
      }));
      // Una chiamata piu recente o il rilascio della scena rendono obsoleto questo caricamento.
      if (disposed || failed || generation !== ghostGeneration) {
        loaded.forEach((assets) => assets?.model.dispose());
        if (disposed || failed) throw new Error('La scena non e disponibile.');
        return;
      }
      const next: GhostSceneInstance[] = [];
      jobs.forEach((job, index) => {
        const assets = loaded[index];
        const skip = { routeId: job.route.routeId, routeName: job.route.routeName, holdId: job.placement.holdId };
        if (!assets) {
          skipped.push(skip);
          return;
        }
        try {
          next.push(createGhost(job.route, job.placement, assets));
        } catch {
          assets.model.dispose();
          skipped.push(skip);
        }
      });
      // I nuovi modelli sono gia acquisiti: rilasciare i precedenti non svuota la cache condivisa.
      const previous = ghosts;
      ghosts = next;
      ghostSkippedHolds = Object.freeze(skipped);
      next.forEach((ghost) => ghostGroup.add(ghost.object));
      releaseGhosts(previous);
      refreshGhostConflicts();
      updateDebugState();
      render();
    },
    setGhostVisibility: (visible) => {
      ghostGroup.visible = visible;
      // L'evidenza rossa delle prese della via segue la visibilita delle ombre; nessun ricalcolo dei conflitti.
      refreshAllHoldAppearances();
      updateDebugState();
      render();
    },
    ghostConflicts: () => currentGhostConflicts,
    ghostSkipped: () => ghostSkippedHolds,
    onGhostConflictsChange: (listener) => {
      if (!failed && !disposed) ghostConflictListeners.add(listener);
      listener(currentGhostConflicts);
      return () => ghostConflictListeners.delete(listener);
    },
    setRevisionComparison: async (revisions, manifest, missing = []) => {
      if (disposed || failed) throw new Error('La scena non e disponibile.');
      const generation = ++comparisonGeneration;
      const definitions = new Map(manifest.map((definition) => [definition.id, definition]));
      const skipped: RevisionOverlaySkippedHold[] = [];
      const jobs: Array<{ revision: RevisionOverlay; placement: ParsedHoldPlacement; definition: HoldManifest }> = [];
      for (const revision of revisions) {
        for (const placement of revision.holds) {
          const parsed = parseHoldPlacement(placement);
          const definition = parsed ? definitions.get(parsed.holdId) : undefined;
          if (!parsed || !definition || !definition.colliderUrl || definition.colliderStatus !== 'Ready') {
            skipped.push({ revision: revision.revision, holdId: String(placement?.holdId) });
            continue;
          }
          jobs.push({ revision, placement: parsed, definition });
        }
      }
      const loaded = await Promise.all(jobs.map(async (job) => {
        try { return await loadHoldAssets(job.definition); }
        catch (error) { reportSkippedAssetError(error); return null; }
      }));
      // Una chiamata piu recente, la chiusura del confronto o il rilascio della scena rendono obsoleto il caricamento.
      if (disposed || failed || generation !== comparisonGeneration) {
        loaded.forEach((assets) => assets?.model.dispose());
        if (disposed || failed) throw new Error('La scena non e disponibile.');
        return Object.freeze([]);
      }
      const materials = new Map<number, MeshStandardMaterial>();
      const materialFor = (color: number): MeshStandardMaterial => {
        let material = materials.get(color);
        if (!material) {
          material = createRevisionMaterial(color);
          materials.set(color, material);
        }
        return material;
      };
      const next: RevisionOverlayInstance[] = [];
      jobs.forEach((job, index) => {
        const assets = loaded[index];
        if (!assets) {
          skipped.push({ revision: job.revision.revision, holdId: job.placement.holdId });
          return;
        }
        try {
          next.push(createRevisionOverlay(job.revision, job.placement, assets, materialFor(job.revision.color)));
        } catch {
          assets.model.dispose();
          skipped.push({ revision: job.revision.revision, holdId: job.placement.holdId });
        }
      });
      // I nuovi modelli sono gia acquisiti: rilasciare i precedenti non svuota la cache condivisa.
      releaseRevisionOverlays();
      revisionOverlays = next;
      revisionMaterials = [...materials.values()];
      next.forEach((overlay) => revisionGroup.add(overlay.object));
      comparisonActive = true;
      missingHoldIds = new Set(missing);
      ghosts.forEach(applyGhostMaterial);
      refreshAllHoldAppearances();
      updateDebugState();
      render();
      return Object.freeze(skipped);
    },
    clearRevisionComparison: () => {
      comparisonGeneration += 1;
      releaseRevisionOverlays();
      comparisonActive = false;
      missingHoldIds = new Set();
      ghosts.forEach(applyGhostMaterial);
      refreshAllHoldAppearances();
      updateDebugState();
      render();
    },
  };
  /** Esito neutro dei comandi di modifica in sola lettura, senza aggiornare l'ultimo comando. */
  const readOnlyAction = (): SceneActionResult => ({ status: 'not-available', message: 'La via e aperta in sola lettura.' });
  /** Rifiuta i comandi di modifica in sola lettura con lo stesso esito neutro di activeCommand. */
  function editableCommand<Args extends unknown[], Result>(
    command: (...args: Args) => Result,
    unavailable: () => Result,
  ): (...args: Args) => Result {
    return activeCommand((...args: Args) => readOnly ? unavailable() : command(...args), unavailable);
  }
  const unavailableScene = (): never => { throw new Error('La scena non e disponibile.'); };
  return {
    ...controller,
    addHold: activeCommand(controller.addHold, () => Promise.reject(new Error('La scena non e disponibile.'))),
    removeHold: editableCommand(controller.removeHold, () => false),
    clearSelection: activeCommand(controller.clearSelection, () => undefined),
    beginAttachTargeting: editableCommand(controller.beginAttachTargeting, readOnlyOr(unavailableAction)),
    updateAttachTarget: editableCommand(controller.updateAttachTarget, () => null),
    commitAttachTarget: editableCommand(controller.commitAttachTarget, readOnlyOr(unavailableAction)),
    detachSelected: editableCommand(controller.detachSelected, readOnlyOr(unavailableAction)),
    beginMoving: editableCommand(controller.beginMoving, readOnlyOr(unavailableAction)),
    moveSelected: editableCommand(controller.moveSelected, readOnlyOr(unavailableAction)),
    beginMoveDrag: editableCommand(controller.beginMoveDrag, readOnlyOr(unavailableAction)),
    updateMoveDrag: editableCommand(controller.updateMoveDrag, () => undefined),
    commitMoveDrag: editableCommand(controller.commitMoveDrag, readOnlyOr(unavailableAction)),
    beginRotating: editableCommand(controller.beginRotating, readOnlyOr(unavailableAction)),
    rotateSelected: editableCommand(controller.rotateSelected, readOnlyOr(unavailableAction)),
    beginRotationDrag: editableCommand(controller.beginRotationDrag, readOnlyOr(unavailableAction)),
    updateRotationDrag: editableCommand(controller.updateRotationDrag, () => undefined),
    commitRotationDrag: editableCommand(controller.commitRotationDrag, readOnlyOr(unavailableAction)),
    cancelTransformDrag: activeCommand(controller.cancelTransformDrag, () => undefined),
    cancelInteraction: activeCommand(controller.cancelInteraction, () => undefined),
    setOrbitEnabled: activeCommand(controller.setOrbitEnabled, () => undefined),
    generateGuideImage: activeCommand(controller.generateGuideImage, () => Promise.reject(new Error('La scena non e disponibile.'))),
    exportState: activeCommand(controller.exportState, unavailableScene),
    restoreState: activeCommand(controller.restoreState, () => Promise.reject(new Error('La scena non e disponibile.'))),
    setReadOnly: activeCommand(controller.setReadOnly, () => undefined),
    generateRoutePreview: activeCommand(controller.generateRoutePreview, () => Promise.reject(new Error('La scena non e disponibile.'))),
    setGhostRoutes: activeCommand(controller.setGhostRoutes, () => Promise.reject(new Error('La scena non e disponibile.'))),
    setGhostVisibility: activeCommand(controller.setGhostVisibility, () => undefined),
    setRevisionComparison: activeCommand(controller.setRevisionComparison, () => Promise.reject(new Error('La scena non e disponibile.'))),
    clearRevisionComparison: activeCommand(controller.clearRevisionComparison, () => undefined),
  };

  /** Distingue l'esito di sola lettura da quello di scena non disponibile. */
  function readOnlyOr(unavailable: () => SceneActionResult): () => SceneActionResult {
    return () => (disposed || failed ? unavailable() : readOnlyAction());
  }
  } catch (error) {
    dispose();
    throw error;
  }
}

/** Conserva l'ordine deterministico della griglia cedendo periodicamente il main thread. */
async function findFirstAvailableSpawnCooperatively<T>(
  candidates: readonly T[],
  isAvailable: (candidate: T, index: number) => boolean,
): Promise<{ readonly candidate: T; readonly index: number } | null> {
  let sliceStartedAt = performance.now();
  for (let index = 0; index < candidates.length; index += 1) {
    if (isAvailable(candidates[index], index)) return { candidate: candidates[index], index };
    if (performance.now() - sliceStartedAt >= 16) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      sliceStartedAt = performance.now();
    }
  }
  return null;
}

/**
 * Materiale condiviso delle ombre: tinta piatta semitrasparente, senza texture ne colori del modello.
 * Con `overlay` (ombre in conflitto) ignora il depth buffer ed e luminoso, cosi resta visibile
 * anche quando la presa della via lo copre o lo contiene interamente.
 */
function createGhostMaterial(color: number, opacity: number, overlay = false): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    depthTest: !overlay,
    roughness: 1,
    metalness: 0,
  });
  if (overlay) material.emissive.setHex(0x7a120c);
  material.name = overlay ? 'RouteGhostConflictMaterial' : 'RouteGhostMaterial';
  return material;
}

/** Materiale di una revisione a confronto: tinta piena della revisione, leggermente emissiva e quasi opaca. */
function createRevisionMaterial(color: number): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color,
    transparent: true,
    opacity: REVISION_OVERLAY_OPACITY,
    roughness: 0.7,
    metalness: 0,
  });
  material.emissive.setHex(color);
  material.emissiveIntensity = 0.25;
  material.name = 'RevisionComparisonMaterial';
  return material;
}

/**
 * Trama delle prese non presenti nella revisione a confronto: strisce diagonali in coordinate di schermo,
 * leggibili da qualunque punto di vista e senza dipendere dalle UV del modello. Se il materiale non ha il
 * punto d'innesto atteso resta il rosso pieno, che la legenda descrive comunque.
 */
function addMissingStripes(material: Material): void {
  // Il punto d'innesto e dopo la conversione di spazio colore: le componenti restano in sRGB.
  const stripe = [16, 8, 0].map((shift) => (((MISSING_STRIPE_COLOR >> shift) & 0xff) / 255).toFixed(4)).join(', ');
  material.onBeforeCompile = (shader) => {
    const anchor = '#include <dithering_fragment>';
    if (!shader.fragmentShader.includes(anchor)) return;
    shader.fragmentShader = shader.fragmentShader.replace(anchor, `${anchor}
      if (mod(gl_FragCoord.x + gl_FragCoord.y, ${MISSING_STRIPE_PERIOD_PX.toFixed(1)}) < ${(MISSING_STRIPE_PERIOD_PX / 2.5).toFixed(1)}) {
        gl_FragColor.rgb = vec3(${stripe});
      }`);
  };
  material.customProgramCacheKey = () => 'missing-hold-stripes';
}

/** Chiave stabile di un'ombra: una presa compare al massimo una volta per via. */
function ghostKey(routeId: string, holdId: string): string {
  return `${routeId}/${holdId}`;
}

/** Crea una copia grafica trasparente condividendo geometrie e texture. */
function createShadow(source: Group, color = 0xffd436): Group {
  const shadow = source.clone(true);
  shadow.name = `${source.name}:shadow`;
  shadow.traverse((object) => {
    delete object.userData.holdModelId;
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const previews = materials.map((material) => {
      const clone = material.clone();
      clone.transparent = true;
      clone.opacity = 0.35;
      clone.depthTest = true;
      clone.depthWrite = false;
      if ('color' in clone && clone.color instanceof Color) clone.color.setHex(color);
      return clone;
    });
    object.material = Array.isArray(object.material) ? previews : previews[0];
  });
  return shadow;
}

/** Aggiorna il colore dei soli materiali preview clonati appartenenti alla shadow. */
function setShadowColor(shadow: Group, color: number): void {
  shadow.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      if ('color' in material && material.color instanceof Color) material.color.setHex(color);
    });
  });
}

/** Rilascia soltanto i materiali preview e mantiene geometrie/texture condivise. */
function disposeShadow(shadow: Group): void {
  shadow.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => material.dispose());
  });
  shadow.removeFromParent();
}

/** Proietta un punto world in coordinate CSS relative al canvas corrente. */
function projectWorldPoint(point: Vector3, camera: PerspectiveCamera, canvas: HTMLCanvasElement): ViewportPoint {
  const projected = point.clone().project(camera);
  return {
    x: (projected.x + 1) * canvas.clientWidth / 2,
    y: (1 - projected.y) * canvas.clientHeight / 2,
  };
}

/** Calcola il diametro fisico della base posteriore dal collider locale della hold. */
function computeBaseFootprint(vertices: readonly number[]): Vector3[] {
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (let index = 2; index < vertices.length; index += 3) {
    minZ = Math.min(minZ, vertices[index]);
    maxZ = Math.max(maxZ, vertices[index]);
  }
  const threshold = minZ + Math.max(0.002, (maxZ - minZ) * 0.02);
  let points: Vector3[] = [];
  for (let index = 0; index < vertices.length; index += 3) {
    if (vertices[index + 2] <= threshold) points.push(new Vector3(vertices[index], vertices[index + 1], vertices[index + 2]));
  }
  if (points.length < 3) {
    points = [];
    for (let index = 0; index < vertices.length; index += 3) points.push(new Vector3(vertices[index], vertices[index + 1], vertices[index + 2]));
  }
  return points;
}

/** Ricava dal footprint locale il diametro fisico usato per il campionamento di aggancio. */
function computeBaseDiameter(points: readonly Vector3[]): number {
  const bounds = new Box3();
  points.forEach((point) => bounds.expandByPoint(new Vector3(point.x, point.y, 0)));
  const size = bounds.getSize(new Vector3());
  return Math.max(Math.hypot(size.x, size.y), 0.01);
}

/** Proietta il bounding box world della hold in pixel CSS relativi al canvas. */
function projectObjectBounds(object: Object3D, camera: PerspectiveCamera, canvas: HTMLCanvasElement): ScreenRect {
  const bounds = new Box3().setFromObject(object);
  const size = canvas.getBoundingClientRect();
  const points = boxCorners(bounds).map((point) => point.project(camera));
  const visiblePoints = points.filter((point) => Number.isFinite(point.x)
    && Number.isFinite(point.y) && point.z >= -1 && point.z <= 1);
  if (visiblePoints.length === 0) return { left: 0, top: 0, right: 0, bottom: 0, visible: false };
  const xs = visiblePoints.map((point) => (point.x + 1) * size.width / 2);
  const ys = visiblePoints.map((point) => (1 - point.y) * size.height / 2);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
    visible: Math.max(...xs) >= 0 && Math.min(...xs) <= size.width
      && Math.max(...ys) >= 0 && Math.min(...ys) <= size.height,
  };
}

/** Espande un bounding box nei suoi otto vertici per la successiva proiezione a schermo. */
function boxCorners(bounds: Box3): Vector3[] {
  return [bounds.min.x, bounds.max.x].flatMap((x) =>
    [bounds.min.y, bounds.max.y].flatMap((y) =>
      [bounds.min.z, bounds.max.z].map((z) => new Vector3(x, y, z))));
}

/**
 * Determina il punto frontale proiettando il centro geometrico verso la superficie lungo -Z.
 * Se il centro della parete e vuoto (finestra, pareti separate) usa il centro del fronte del bounding box.
 */
export function findFrontReference(root: Object3D, center: Vector3, bounds: Box3): Vector3 {
  const depth = Math.max(bounds.max.z - bounds.min.z, 1);
  const raycaster = new Raycaster(
    new Vector3(center.x, center.y, bounds.max.z + depth),
    new Vector3(0, 0, -1),
  );
  const intersections = raycaster.intersectObject(root, true)
    .filter((intersection) => Number.isFinite(intersection.point.z))
    .sort((left, right) => right.point.z - left.point.z);
  return intersections[0]?.point.clone() ?? new Vector3(center.x, center.y, bounds.max.z);
}

/** Risale dalla mesh colpita fino alla radice istanza annotata. */
function findHoldId(object: Object3D): string | null {
  let current: Object3D | null = object;
  while (current) {
    if (typeof current.userData.holdModelId === 'string') {
      return current.userData.holdModelId;
    }
    current = current.parent;
  }
  return null;
}

/** Individua una volta il baricentro di un triangolo reale front-facing. */
function findPickPointWorld(root: Group, camera: PerspectiveCamera): Vector3 {
  let point: Vector3 | undefined;
  root.updateWorldMatrix(true, true);
  root.traverse((object) => {
    if (point || !(object instanceof Mesh)) return;
    const position = object.geometry.getAttribute('position');
    if (!position || position.count < 3) return;
    const index = object.geometry.index;
    const triangleCount = Math.floor((index?.count ?? position.count) / 3);
    for (let triangle = 0; triangle < triangleCount; triangle += 1) {
      const aIndex = index?.getX(triangle * 3) ?? triangle * 3;
      const bIndex = index?.getX(triangle * 3 + 1) ?? triangle * 3 + 1;
      const cIndex = index?.getX(triangle * 3 + 2) ?? triangle * 3 + 2;
      const a = new Vector3().fromBufferAttribute(position, aIndex).applyMatrix4(object.matrixWorld);
      const b = new Vector3().fromBufferAttribute(position, bIndex).applyMatrix4(object.matrixWorld);
      const c = new Vector3().fromBufferAttribute(position, cIndex).applyMatrix4(object.matrixWorld);
      const normal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
      const center = a.add(b).add(c).multiplyScalar(1 / 3);
      const projected = center.clone().project(camera);
      if (normal.dot(new Vector3().subVectors(camera.position, center)) > 0
        && Math.abs(projected.x) < 0.95
        && Math.abs(projected.y) < 0.95
        && Math.abs(projected.z) <= 1) {
        point = center;
        break;
      }
    }
  });
  return point ?? new Box3().setFromObject(root).getCenter(new Vector3());
}

/** Proietta il punto di picking memorizzato senza scandire nuovamente la geometria. */
function projectCachedPickPoint(instance: HoldSceneInstance, camera: PerspectiveCamera): readonly number[] {
  instance.object.updateWorldMatrix(true, false);
  const projected = instance.pickPointLocal.clone().applyMatrix4(instance.object.matrixWorld).project(camera);
  return [projected.x, projected.y];
}

/** Conserva i materiali originali delle mesh per ripristinare l'aspetto dopo la selezione. */
function captureMaterials(root: Group): ReadonlyMap<Mesh, Material | Material[]> {
  const materials = new Map<Mesh, Material | Material[]>();
  root.traverse((object) => {
    if (object instanceof Mesh) {
      materials.set(object, object.material as Material | Material[]);
    }
  });
  return materials;
}

/**
 * Applica alla presa l'aspetto richiesto clonando i materiali originali senza modificare il modello catalogo.
 * I cloni derivati precedenti sono rilasciati a ogni cambio; un aspetto invariato non crea nuovi materiali.
 */
function setHoldAppearance(instance: HoldSceneInstance, appearance: HoldAppearance): void {
  const current = instance.appearance;
  if (current.selected === appearance.selected && current.conflict === appearance.conflict
    && current.muted === appearance.muted && current.missing === appearance.missing) return;
  instance.appearance = appearance.selected || appearance.conflict || appearance.muted || appearance.missing
    ? appearance : ORIGINAL_APPEARANCE;
  for (const [mesh, original] of instance.originalMaterials) {
    const previous = instance.highlightedMaterials.get(mesh);
    (Array.isArray(previous) ? previous : previous ? [previous] : []).forEach((material) => material.dispose());
    instance.highlightedMaterials.delete(mesh);
    if (instance.appearance === ORIGINAL_APPEARANCE) {
      mesh.material = original;
      continue;
    }
    const derived = (Array.isArray(original) ? original : [original])
      .map((material) => decorateHoldMaterial(material, appearance));
    const value = Array.isArray(original) ? derived : derived[0];
    instance.highlightedMaterials.set(mesh, value);
    mesh.material = value;
  }
}

/**
 * Clona un materiale della presa applicando le evidenziazioni su canali distinti:
 * il conflitto rende la presa traslucida e virata al rosso (con bagliore rosso se non selezionata),
 * cosi l'ombra rossa piena che compenetra resta leggibile al suo interno;
 * la selezione usa il bagliore arancio o, per i materiali unlit, schiarisce il colore.
 */
function decorateHoldMaterial(material: Material, appearance: HoldAppearance): Material {
  const clone = material.clone();
  const color = 'color' in clone && clone.color instanceof Color ? clone.color : null;
  const emissive = 'emissive' in clone && clone.emissive instanceof Color ? clone.emissive : null;
  if (appearance.missing) {
    // Rosso pieno senza texture, attraversato da strisce diagonali chiare: la presa non e nella revisione.
    if ('map' in clone) (clone as { map: unknown }).map = null;
    color?.setHex(MISSING_HOLD_COLOR);
    emissive?.setHex(MISSING_HOLD_COLOR);
    if (emissive && 'emissiveIntensity' in clone) clone.emissiveIntensity = 0.35;
    addMissingStripes(clone);
    clone.needsUpdate = true;
    return clone;
  }
  if (appearance.muted) {
    // Grigio piatto semitrasparente come le ombre: niente texture, colori o bagliori del modello.
    clone.transparent = true;
    clone.opacity = Math.min(clone.opacity, MUTED_HOLD_OPACITY);
    clone.depthWrite = false;
    if ('map' in clone) (clone as { map: unknown }).map = null;
    color?.setHex(MUTED_HOLD_COLOR);
    emissive?.setHex(0x000000);
    clone.needsUpdate = true;
    return clone;
  }
  if (appearance.conflict) {
    clone.transparent = true;
    clone.opacity = Math.min(clone.opacity, CONFLICT_HOLD_OPACITY);
    clone.depthWrite = false;
    color?.lerp(new Color(CONFLICT_COLOR), 0.55);
    if (emissive && !appearance.selected) {
      emissive.setHex(CONFLICT_COLOR);
      if ('emissiveIntensity' in clone) clone.emissiveIntensity = 0.5;
    }
  }
  if (appearance.selected) {
    if (emissive) {
      emissive.setHex(0xe6a25c);
      if ('emissiveIntensity' in clone) clone.emissiveIntensity = 0.45;
    } else if (color) {
      // Materiali unlit (senza emissive): l'evidenziazione schiarisce il colore verso la tinta di selezione.
      color.lerp(new Color(0xffd9a8), 0.45);
    }
  }
  return clone;
}

/** Posiziona camera e target in funzione del bounding box reale della parete. */
function frameWall(
  camera: PerspectiveCamera,
  controls: OrbitControls,
  bounds: Box3,
  center: Vector3,
  size: Vector3,
): void {
  const maxDimension = Math.max(size.x, size.y, size.z, 1);
  const halfFieldOfView = MathUtils.degToRad(camera.fov / 2);
  const distance = (maxDimension / 2) / Math.tan(halfFieldOfView) * 1.35;
  camera.position.copy(center).add(new Vector3(0, maxDimension * 0.08, distance));
  camera.near = Math.max(distance / 10_000, 0.001);
  camera.far = Math.max(distance * 100, bounds.max.length() * 4);
  camera.updateProjectionMatrix();
  camera.lookAt(center);

  controls.target.copy(center);
  // Zoom fino al punto di lavoro: distanza minima costante e avvicinamento verso il cursore.
  controls.minDistance = MIN_CAMERA_DISTANCE_METERS;
  controls.zoomToCursor = true;
  controls.maxDistance = maxDimension * 20;
  controls.update();
}
