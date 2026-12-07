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
}

export interface RegionsDocument {
  nextId: number;
  revision: number;
  lastOperation: string;
  parameters: RegionParameters;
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
