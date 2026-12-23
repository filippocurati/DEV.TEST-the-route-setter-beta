/** Tipi delle risposte dell'API di Holds Splitter (§9.2), con i nomi in camelCase del server. */

export type StageState = 'notRun' | 'running' | 'completed' | 'stale' | 'failed' | 'interrupted';
export type StageName = 'analysis' | 'extraction' | 'reconstruction' | 'export';
export type ScaleSide = 'long' | 'short';

export interface StageStatus {
  state: StageState;
  message?: string;
  updatedAt?: string;
  durationSeconds?: number;
}

export interface RegionParameters {
  minHeightMm: number;
  openingMm: number;
  minAreaMm2: number;
}

export interface SessionDocument {
  schemaVersion: number;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  source: {
    path: string;
    sizeBytes: number;
    lastWriteTimeUtc: string;
    vertexCount: number;
    triangleCount: number;
    hasVertexColor: boolean;
  };
  user: {
    panelLongMm: number;
    panelShortMm: number;
    expectedHolds?: number | null;
    hasGlossyHolds: boolean;
  };
  parameters: {
    cellMm: number;
    autoCellSize: boolean;
    regions: RegionParameters;
    marginMm: number;
    scaleFrom: ScaleSide;
    panelCorrection?: {
      cornersFile?: number[][] | null;
      scaleMeasure?: { pointAFile: number[]; pointBFile: number[]; distanceMm: number } | null;
    } | null;
  };
  stages: Record<StageName, StageStatus>;
}

export interface AnalysisInfo {
  rasterWidth: number;
  rasterHeight: number;
  cellMm: number;
  revision: number;
  undoDepth: number;
  undoOperation?: string | null;
  files: string[];
}

export interface SessionDetail {
  session: SessionDocument;
  warnings: string[];
  busy: boolean;
  analysis?: AnalysisInfo | null;
}

export interface SessionSummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  stages: Record<StageName, StageStatus>;
  regions?: number | null;
  expectedHolds?: number | null;
  sourcePath: string;
  busy: boolean;
}

export interface OutsideSide {
  side: string;
  vertices: number;
  verticesBeyondWarningDistance: number;
  areaBeyondWarningDistanceMm2: number;
  maxDistanceMm: number;
  warned: boolean;
}

/** Contenuto di <code>analysis/panel.json</code> (solo i campi usati dall'interfaccia). */
export interface PanelDocument {
  longMm: number;
  shortMm: number;
  declaredLongMm: number;
  declaredShortMm: number;
  mmPerUnit: number;
  scaleSource: string;
  alternativeMmPerUnit: number;
  alternativeScaleSource: string;
  alternativeScaleDifferencePercent: number;
  measuredAspect: number;
  declaredAspect: number;
  rotationDeg: number;
  rectangleSource?: string;
  cellMm: number;
  rasterWidth: number;
  rasterHeight: number;
  surfaceRmsMm: number;
  outsideData?: { minHeightMm: number; sides: OutsideSide[] } | null;
  warnings: string[];
}

export interface RegionInfo {
  id: number;
  fingerprint: string;
  cells: number;
  areaMm2: number;
  boundsCells: number[];
  boundsMm: number[];
  maxHeightMm: number;
  meanColorSrgb: number[];
  noDataFraction: number;
  touchesBorder: boolean;
  labelCellIj: number[];
  /** Presente se la regione è nata dall'unione automatica attraverso un buco senza dati (prese lucide): da verificare. */
  autoMerge?: AutoMergeInfo | null;
}

/** Unione automatica di più regioni attraverso un buco senza dati. */
export interface AutoMergeInfo {
  parts: number;
  holeAreaMm2: number;
  regionBoundaryFraction: number;
}

export interface RegionsDocument {
  nextId: number;
  revision: number;
  lastOperation: string;
  parameters: RegionParameters;
  /** Vero se l'ultima identificazione automatica ha unito le regioni separate da buchi senza dati (prese lucide). */
  mergeGlossyHoles?: boolean;
  expectedHolds?: number | null;
  expectedComparison?: string | null;
  regions: RegionInfo[];
}

export interface RegionOperationResponse {
  operation: string;
  resultIds: number[];
  regions: RegionsDocument;
  undoDepth: number;
  undoOperation?: string | null;
  /** Avvisi dell'operazione: regioni rimaste separate dopo "aggiungi", regioni unite automaticamente dopo "ricalcola". */
  notices?: string[] | null;
}

export type JobState = 'running' | 'completed' | 'failed' | 'canceled';

export interface JobInfo {
  id: string;
  kind: string;
  sessionId?: string | null;
  description: string;
  state: JobState;
  fraction: number;
  stage: string;
  message: string;
  error?: string | null;
  cancelRequested: boolean;
  startedAt: string;
  finishedAt?: string | null;
  /** Esito del lavoro, se previsto (estrazione: prese estratte e ricostruite; export: cartelle create). */
  result?: unknown;
}

export interface FileSystemEntry {
  name: string;
  path: string;
  kind: 'drive' | 'directory' | 'file';
  sizeBytes?: number | null;
}

export interface FileSystemListing {
  path?: string | null;
  parent?: string | null;
  entries: FileSystemEntry[];
}

export interface GlbModelInfo {
  path: string;
  fileSizeBytes: number;
  vertexCount: number;
  triangleCount: number;
  hasVertexColor: boolean;
  colorFormat?: string | null;
  textureKind: string;
  attributes: string[];
  generator?: string | null;
}

/** Punto nel riferimento del pannello, in millimetri. */
export interface PointMm {
  x: number;
  y: number;
}

/** Stato di una presa (§6.8). */
export type HoldStatus = 'valid' | 'toReview' | 'discarded';

/** Correzione locale nel riferimento della presa (mm, §5.1). */
export interface LocalCorrection {
  mode: 'fill' | 'smooth';
  center: number[];
  radiusMm: number;
}

/** Modo del passo "zona lucida come superficie tesa": segue la sessione, acceso o spento. */
export type GlossyFillMode = 'auto' | 'on' | 'off';

/** Trattamento delle isole di dati nella zona lucida. */
export type GlossyFillIslands = 'coherent' | 'discard' | 'keep';

/** Superficie della zona lucida: piana o tesa (membrana) o curva o bombata (biarmonica). */
export type GlossyFillSurface = 'membrane' | 'biharmonic';

/** Parametri del passo "zona lucida come superficie tesa" (assenti = predefiniti). */
export interface GlossyFillSettings {
  mode: GlossyFillMode;
  islands: GlossyFillIslands;
  coverageThreshold: number;
  coverageWindowMm: number;
  surface: GlossyFillSurface;
}

/** Parametri di ricostruzione di una presa. */
export interface ReconstructionSettings {
  cutHeightMm: number;
  maxTriangles?: number;
  smoothingIterations: number;
  targetTriangles: number;
  corrections: LocalCorrection[];
  /** Zona lucida come superficie tesa; assente = predefiniti (modo auto). */
  glossyFill?: GlossyFillSettings | null;
  /** Solo nei parametri dell'ultima ricostruzione: vero se il passo era acceso. */
  glossyFillEnabled?: boolean | null;
  /** Forme dalla foto (messe a punto, applicate da "Rigenera la presa"); assente se non ce ne sono. */
  photoShapes?: PhotoShapeSetting[] | null;
  /** Tratti della gomma (messe a punto, applicati da "Rigenera la presa"); assente se non ce ne sono. */
  eraserStrokes?: BrushStroke[] | null;
}

/** Tratto di pennello (gomma: id <code>g&lt;n&gt;</code>; area della levigatura: id <code>m&lt;n&gt;</code> e tipo). Mm nel riferimento della presa. */
export interface BrushStroke {
  id: string;
  kind?: 'leviga' | 'proteggi' | null;
  radiusMm: number;
  points: number[][];
}

/** Tratto nuovo (l'id lo assegna il server; i punti vengono compattati). */
export interface BrushStrokeInput {
  kind?: 'leviga' | 'proteggi';
  radiusMm: number;
  points: number[][];
}

/** Modifica di un elenco di tratti: prima <code>clear</code>, poi <code>remove</code>, poi <code>add</code>. */
export interface BrushStrokesPatch {
  clear?: boolean;
  remove?: string[];
  add?: BrushStrokeInput[];
}

/** Esito della gomma nell'ultima ricostruzione (blocco eraser di metrics.json). */
export interface EraserMetrics {
  enabled: boolean;
  applied?: boolean | null;
  removedPoints?: number | null;
  removedAreaMm2?: number | null;
  removedAreaRatio?: number | null;
  removedVolumeMm3?: number | null;
  footprintBeforeMm2?: number | null;
  footprintAfterMm2?: number | null;
  detachedPieces?: number | null;
  erasedSurfaceAreaRatio?: number | null;
  reconstructedAreaRatioOutsideIntended?: number | null;
  warnings: string[];
  [key: string]: unknown;
}

/** Levigatura della presa nel riepilogo (assente se mai impostata). */
export interface ShapeSmoothingSummary {
  level: number;
  scaleMm: number;
  edgeSensitivity: number;
  strokes: number;
  /** Chiave della forma levigata (vuota se spenta): entra nella chiave dell'anteprima. */
  key: string;
}

/** Quando vale una levigatura. */
export type SmoothingApplies = 'subito' | 'rigenera';

/** Misure della levigatura della presa (forma regolare, non necessariamente vera). */
export interface HoldSmoothingMetricsInfo {
  level: number;
  scaleMm: number;
  edgeSensitivity: number;
  edgeAngleDeg: number;
  vertices: number;
  freeVertices: number;
  edgeVertices: number;
  baseVertices: number;
  maskedVertices: number;
  rmsDisplacementMm: number;
  rmsDisplacementFreeMm: number;
  maxDisplacementMm: number;
  volumeBeforeMm3: number;
  volumeFilteredMm3: number;
  volumeAfterMm3: number;
  volumeChangePercent: number;
  solverIterations: number;
  notice: string;
}

/** Quadro unico delle levigature (<code>GET/PATCH …/smoothing</code>). */
export interface SmoothingOverview {
  reconFingerprint?: string | null;
  /** Ordine di applicazione: lisciaQui, ricostruzione (nel worker), presa, zonaLucida (sulla mesh salvata). */
  order: string[];
  reconstruction: { iterations: number; appliedIterations?: number | null; maxIterations: number; applies: SmoothingApplies; pending: boolean };
  localSmooth: {
    corrections: LocalCorrection[];
    applied: LocalCorrection[];
    minRadiusMm: number;
    maxRadiusMm: number;
    maxCorrections: number;
    fillCorrections: number;
    applies: SmoothingApplies;
    pending: boolean;
  };
  hold: {
    level: number;
    scaleMm: number;
    edgeSensitivity: number;
    edgeAngleDeg: number;
    strokes: BrushStroke[];
    key: string;
    fixedBelowZMm: number;
    metrics?: HoldSmoothingMetricsInfo | null;
    applies: SmoothingApplies;
    notice: string;
  };
  glossy: { available: boolean; reason?: string | null; iterations: number; strength: 'normale' | 'forte'; maxIterations: number; applies: SmoothingApplies };
}

/** Modifica del quadro delle levigature: campi assenti = invariati. */
export interface SmoothingPatch {
  reconstruction?: { iterations?: number };
  /** Elenco completo delle "liscia qui" (le "riempi qui" restano). */
  localSmooth?: { center: number[]; radiusMm: number }[];
  hold?: { level?: number; edgeSensitivity?: number; strokes?: BrushStrokesPatch };
  glossy?: { iterations?: number; strength?: 'normale' | 'forte' };
}

/** Mesh esatta di recon.ply (<code>GET …/recon-mesh</code>): float32 mm e uint32 little-endian in base64. */
export interface ReconMeshResponse {
  reconFingerprint: string;
  vertexCount: number;
  triangleCount: number;
  positionsF32: string;
  trianglesU32: string;
  fixedBelowZMm: number;
}

/** Esito del passo della zona lucida nell'ultima ricostruzione (blocco glossyFill di metrics.json). */
export interface GlossyFillMetrics {
  enabled: boolean;
  applied?: boolean | null;
  areaMm2?: number | null;
  filledSurfaceAreaRatio?: number | null;
  reconstructedAreaRatioOutsideFill?: number | null;
  filledVertexRatio?: number | null;
}

/** Riepilogo di una presa per la griglia e il dettaglio. */
export interface HoldSummary {
  id: number;
  name: string;
  extracted: boolean;
  upToDate: boolean;
  status?: HoldStatus | null;
  statusSetByUser: boolean;
  autoStatus?: HoldStatus | null;
  statusReasons: string[];
  hasReconstruction: boolean;
  sizeMm?: number[] | null;
  triangles?: number | null;
  volumeMm3?: number | null;
  reconstructedAreaRatio?: number | null;
  failedChecks: string[];
  openBoundaries?: { count: number; maxPerimeterMm: number } | null;
  warnings: string[];
  noDataFraction: number;
  touchesBorder: boolean;
  scanColorSrgb?: number[] | null;
  finalColorSrgb?: number[] | null;
  finalColorLinear?: number[] | null;
  settings?: ReconstructionSettings | null;
  /** Parametri dell'ultima ricostruzione. */
  reconstructedWith?: ReconstructionSettings | null;
  /** Vero se la prossima ricostruzione userebbe il passo della zona lucida. */
  glossyFillActive?: boolean;
  pendingChanges: boolean;
  /** Cosa è cambiato rispetto all'ultima ricostruzione, in italiano. */
  pendingChangeList?: string[];
  /** Note informative dell'ultima ricostruzione (non cambiano lo stato). */
  statusNotes?: string[];
  /** Esito del passo della zona lucida, se era acceso. */
  glossyFill?: GlossyFillMetrics | null;
  /** Superficie inventata usata dallo stato automatico (fuori dalla zona riempita, se applicata). */
  reconstructedAreaRatioForStatus?: number | null;
  /** Unione automatica della regione attraverso un buco senza dati: da verificare. */
  autoMerge?: AutoMergeInfo | null;
  hasPreview: boolean;
  version: string;
  lastReconstruction?: { finishedAt?: string; durationSeconds?: number; peakMemoryMb?: number; exitCode?: number; timedOut?: boolean; message?: string | null } | null;
  exportable: boolean;
  /** Zone grip e lucido salvate (assenti se la presa non ha zone). */
  zones?: ZoneSummary | null;
  /** Esito delle forme dalla foto nell'ultima ricostruzione (blocco photoShapes di metrics.json), se c'erano. */
  photoShapes?: PhotoShapesMetrics | null;
  /** Conteggi dei riporti dalla foto (assente se la presa non ne ha). */
  photoTransfers?: PhotoTransferSummary | null;
  /** Levigatura della presa (si applica subito); assente se mai impostata. */
  shapeSmoothing?: ShapeSmoothingSummary | null;
  /** Tratti della gomma nei parametri attuali. */
  eraserStrokes?: number;
  /** Esito della gomma nell'ultima ricostruzione, se aveva tratti. */
  eraser?: EraserMetrics | null;
}

/** Stato delle zone: nessuna, valide, non più valide (presa ricostruita dopo il salvataggio). */
export type ZonesState = 'none' | 'valid' | 'stale';

/** Riepilogo delle zone di una presa. */
export interface ZoneSummary {
  state: ZonesState;
  /** Vero se anteprima ed export usano le zone (prese lucide attive e zone valide). */
  used: boolean;
  glossyFraction: number;
  source: string;
  updatedAt: string;
  /** Passate di levigatura della zona lucida. */
  glossySmoothingIterations?: number;
  glossySmoothingStrength?: 'normale' | 'forte';
}

/** Materiale di una zona come nell'export (§5.3). */
export interface ZoneMaterialInfo {
  zone: 0 | 1;
  name: string;
  baseColorLinear: number[];
  roughness: number;
}

/** Risposta di <code>GET/PUT/DELETE …/zones</code>. */
export interface ZonesInfo {
  enabled: boolean;
  state: ZonesState;
  used: boolean;
  reconFingerprint?: string | null;
  triangleCount: number;
  labels?: number[] | null;
  source?: string | null;
  updatedAt?: string | null;
  glossyFraction?: number | null;
  revision?: string | null;
  materials: ZoneMaterialInfo[];
  /** Passate di levigatura della zona lucida salvate con le zone (0 = nessuna). */
  glossySmoothingIterations?: number;
  /** Intensità della levigatura: normale (Taubin) o forte (laplaciano). */
  glossySmoothingStrength?: 'normale' | 'forte';
}

/** Proposta automatica delle zone (non salvata). */
export interface ZoneProposal {
  proposed: boolean;
  message: string;
  separation: number;
  separationThreshold: number;
  centerDistance: number;
  valleyRatio: number;
  valleyThreshold: number;
  sampleFractions: number[];
  areaFractions: number[];
  centersLab: number[][];
  labels?: number[] | null;
  samples: number;
}

export interface ZoneProposalResponse {
  reconFingerprint: string;
  proposal: ZoneProposal;
}

export interface HoldList {
  holds: HoldSummary[];
  exportable: number;
  toExtract: number;
  toReconstruct: number;
}

export interface HoldDetail {
  hold?: HoldSummary | null;
  regionExists: boolean;
  rawBoundsMm?: unknown;
  rawVertices: number;
  rawTriangles: number;
  originPanelMm: number[];
  metrics?: Record<string, unknown> | null;
}

/** Campi modificabili di una presa. <code>status: 'auto'</code> torna allo stato automatico. */
export interface HoldPatch {
  name?: string;
  status?: HoldStatus | 'auto';
  cutHeightMm?: number;
  smoothingIterations?: number;
  targetTriangles?: number;
  corrections?: LocalCorrection[];
  /** Zona lucida come superficie tesa: solo le chiavi indicate cambiano. */
  glossyFill?: Partial<GlossyFillSettings>;
  /** Torna ai parametri dell'ultima ricostruzione ("Annulla le modifiche"). */
  revertToLastReconstruction?: boolean;
  /** Elenco completo delle forme dalla foto da tenere, nell'ordine (id esistenti; tolte = eliminate). */
  photoShapes?: { id: string; shape?: PhotoShapeKind; edgeMarginMm?: number }[];
  /** Tratti della gomma (messa a punto: vale con "Rigenera la presa"). */
  eraser?: BrushStrokesPatch;
}

export interface ExportEntry {
  holdId: number;
  name: string;
  number: number;
  folder: string;
  preview?: string | null;
  triangles: number;
  warnings: string[];
  /** <code>unica</code> (un materiale) o <code>zone</code> (grip e lucido). */
  finish?: 'unica' | 'zone';
  materials?: { name: string; baseColorLinear: number[]; roughness: number; triangles: number }[];
}

export interface ExportJobResult {
  targetDirectory: string;
  exported: ExportEntry[];
  skipped: string[];
  message: string;
}

// ---------------------------------------------------------------------------------------------------------------
// Foto del pannello e riporti dalla foto (vedi README, "Foto e riporti dalla foto").
// Pixel della foto: piena risoluzione dopo l'orientamento EXIF, centro del pixel in alto a sinistra = (0, 0).
// ---------------------------------------------------------------------------------------------------------------

export type PhotoStatus = 'nonAllineata' | 'allineata' | 'fallita';
export type PhotoMethod = 'auto' | 'manuale';

/** Camera pinhole con distorsione radiale: c = R·P + t (P nel pannello, mm); u = fx·x'·d + cx, v = fy·y'·d + cy. */
export interface PhotoCamera {
  model: 'pinhole-radiale';
  width: number;
  height: number;
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  k1: number;
  k2: number;
  /** Righe di R (pannello → camera). */
  rotation: number[][];
  /** t, mm. */
  translation: number[];
  /** Centro della fotocamera nel pannello, mm. */
  centerMm: number[];
}

export interface PhotoAlignmentQuality {
  reprojectionErrorPx: number;
  reprojectionErrorP90Px: number;
  /** Errore mediano sul pannello (punti di prova, o di adattamento se measuredOnFitPoints). */
  errorMm: number;
  errorP90Mm: number;
  correspondences: number;
  testPoints: number;
  measuredOnFitPoints: boolean;
  mmPerPx: number;
  viewTiltDeg: number;
  intrinsics: string;
  via: string;
}

export interface PhotoManualPoint {
  photoPx: number[];
  panelMm: number[];
}

export interface PhotoInfo {
  id: string;
  originalName: string;
  width: number;
  height: number;
  previewWidth: number;
  previewHeight: number;
  sizeBytes: number;
  status: PhotoStatus;
  method?: PhotoMethod | null;
  message?: string | null;
  /** Solo se allineata (per l'analisi attuale). */
  camera?: PhotoCamera | null;
  quality?: PhotoAlignmentQuality | null;
  manualPoints: PhotoManualPoint[];
  focalPx?: number | null;
  focalSource?: string | null;
  exif?: Record<string, unknown> | null;
  addedAt: string;
  alignedAt?: string | null;
}

export interface PhotosResponse {
  photos: PhotoInfo[];
  analysisAvailable: boolean;
  minManualPoints: number;
  recommendedManualPoints: number;
}

export interface PhotoUploadResponse {
  added: PhotoInfo[];
  errors: { name: string; error: string }[];
}

/** result del lavoro photoAlignment. */
export interface PhotoAlignJobResult {
  photos: { id: string; status: PhotoStatus; method: PhotoMethod; message?: string | null; quality?: PhotoAlignmentQuality | null }[];
  seconds: number;
}

export interface HoldPhotoInfo {
  photoId: string;
  originalName: string;
  /** [x0, y0, x1, y1] in pixel della foto, con margine del 10%, tagliato alla foto. */
  holdRectPx: number[];
  insideImageFraction: number;
  inFront: boolean;
  visible: boolean;
  viewCos: number;
  mmPerPx: number;
  distanceMm: number;
  alignmentErrorMm?: number | null;
}

export interface HoldPhotosResponse {
  holdId: number;
  photos: HoldPhotoInfo[];
}

/** Dati per proiettare i vertici di view.glb sulla foto (formula esatta nel README). */
export interface HoldPhotoProjection {
  photoId: string;
  width: number;
  height: number;
  camera: PhotoCamera;
  /** (ox, oy) = originPanelMm della presa. */
  originMm: number[];
  /** s0..s5 della superficie del pannello. */
  surface: number[];
  /** 3×4 lineare, punto della presa in mm → pixel omogeneo. */
  projectionLocalMm: number[][];
  /** 3×4 lineare, vertice di view.glb in metri → pixel omogeneo. */
  projectionViewGlb: number[][];
  approximationMaxErrorPx: number;
  holdRectPx: number[];
  insideImageFraction: number;
  inFront: boolean;
  viewCos: number;
  mmPerPx: number;
  distanceMm: number;
}

export type PhotoTransferKind = 'zona' | 'colore' | 'forma';
export type PhotoColorScope = 'selezione' | 'zonaGrip' | 'zonaLucida';
export type PhotoShapeKind = 'piana' | 'curva';

export interface PhotoShapeSetting {
  id: string;
  photoId: string;
  contourPx: number[][];
  shape: PhotoShapeKind;
  edgeMarginMm: number;
  camera: PhotoCamera;
  createdAt: string;
}

export interface SampledColor {
  srgb: number[];
  pixels: number;
  usedPixels: number;
  iqrSrgb: number[];
  wellLitOnly: boolean;
}

export interface TransferApplication {
  reconFingerprint: string;
  /** Indici dei triangoli di recon.ply / view.glb scelti. */
  triangles: number[];
  triangleCount: number;
  areaMm2: number;
  insideContour: number;
  hiddenTriangles: number;
  grazingTriangles: number;
  warnings: string[];
  appliedAt: string;
}

export interface PhotoShapeMetrics {
  id: string;
  shape: PhotoShapeKind;
  applied: boolean;
  message?: string | null;
  warnings: string[];
  areaMm2?: number | null;
  fitRmsMm?: number | null;
  goodDataFraction?: number | null;
  /** Altre metriche del worker (tiltDeg, normal, meshDeviationMm, …). */
  [key: string]: unknown;
}

export interface PhotoShapesMetrics {
  enabled: boolean;
  applied?: boolean | null;
  shapes: PhotoShapeMetrics[];
  shapedVertexRatio?: number | null;
  shapedSurfaceAreaRatio?: number | null;
  reconstructedAreaRatioOutsideIntended?: number | null;
}

export interface PhotoTransferSummary {
  zones: number;
  colors: number;
  shapes: number;
  toReapply: string[];
  staleColors: string[];
}

export type PhotoTransferState = 'applicato' | 'daRiapplicare' | 'applicata' | 'nonApplicata' | 'daRigenerare';

export interface PhotoTransferItem {
  id: string;
  kind: PhotoTransferKind;
  photoId: string;
  contourPx: number[][];
  camera: PhotoCamera;
  createdAt: string;
  state: PhotoTransferState;
  zone?: 'grip' | 'lucido' | null;
  scope?: PhotoColorScope | null;
  colorSrgb?: number[] | null;
  colorSource?: 'foto' | 'utente' | null;
  sampled?: SampledColor | null;
  minCos?: number | null;
  shape?: PhotoShapeKind | null;
  edgeMarginMm?: number | null;
  result?: TransferApplication | null;
  metrics?: PhotoShapeMetrics | null;
}

export interface PhotoTransferList {
  holdId: number;
  reconFingerprint?: string | null;
  glossyEnabled: boolean;
  items: PhotoTransferItem[];
  toReapply: string[];
  staleColors: string[];
  shapesPending: boolean;
}

export interface NewPhotoTransfer {
  photoId: string;
  kind: PhotoTransferKind;
  contourPx: number[][];
  zone?: 'grip' | 'lucido';
  scope?: PhotoColorScope;
  /** Colore indicato dall'utente (sRGB 0–255); assente = campionato dalla foto. */
  colorSrgb?: number[];
  shape?: PhotoShapeKind;
  edgeMarginMm?: number;
  minCos?: number;
}

export interface PhotoTransferAddedResponse {
  item: PhotoTransferItem;
  zonesUpdated: boolean;
  list: PhotoTransferList;
}

export interface PhotoTransferDeletedResponse {
  zonesUpdated: boolean;
  list: PhotoTransferList;
}

export interface PhotoTransferReapplyResponse {
  result: { applied: string[]; failed: string[]; zonesUpdated: boolean; camerasUpdated: string[]; warnings: string[] };
  list: PhotoTransferList;
}

export interface AppearanceMaterial {
  /** 0 grip, 1 lucido, ≥ 2 colore dalla foto su una selezione. */
  id: number;
  name: string;
  baseColorLinear: number[];
  baseColorSrgb: number[];
  roughness: number;
}

export interface HoldAppearance {
  reconFingerprint: string;
  triangleCount: number;
  zonesUsed: boolean;
  materials: AppearanceMaterial[];
  /** Id del materiale per triangolo (stesso ordine di view.glb); null = un solo materiale. */
  triangleMaterial?: number[] | null;
  appearanceKey: string;
  staleColorTransfers: string[];
  ignoredColorTransfers: string[];
}
