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
