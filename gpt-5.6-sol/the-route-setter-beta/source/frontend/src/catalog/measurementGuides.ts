import { BufferGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Vector3 } from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { formatMillimeters, type HoldDimensions } from '../holds/holdMeasurements';

/** Asse di una quota: X larghezza, Y altezza, Z profondita. */
export type MeasureAxis = 'x' | 'y' | 'z';

/** Colori delle quote, condivisi con la legenda del pannello misure (vedi style.css). */
export const MEASURE_AXIS_COLORS: Readonly<Record<MeasureAxis, number>> = {
  x: 0xff7a6b,
  y: 0x6be39a,
  z: 0x6cb8ff,
};

/** Geometria di una quota: segmento principale, linee di richiamo e posizione dell'etichetta. */
export interface DimensionLayout {
  readonly axis: MeasureAxis;
  /** Estremi della linea di quota. */
  readonly line: readonly [Vector3, Vector3];
  /** Linee di richiamo dal bordo del modello fino oltre la linea di quota (fungono da terminali). */
  readonly extensions: readonly (readonly [Vector3, Vector3])[];
  readonly label: Vector3;
}

/** Distanza delle quote dal modello, in proporzione alla dimensione massima. */
const GAP_RATIO = 0.14;
/** Le linee di richiamo superano la linea di quota di questa frazione della distanza. */
const OVERSHOOT = 1.35;

/**
 * Calcola le tre quote di un modello centrato nell'origine con dimensioni `size` (metri).
 * Le quote si appoggiano allo spigolo anteriore in basso a destra (x max, y min, z max):
 * larghezza sotto il bordo inferiore, altezza a destra, profondita lungo lo spigolo inferiore destro.
 */
export function dimensionLayouts(size: Vector3): DimensionLayout[] {
  const hx = size.x / 2;
  const hy = size.y / 2;
  const hz = size.z / 2;
  const gap = Math.max(size.x, size.y, size.z, 0.001) * GAP_RATIO;
  const over = gap * OVERSHOOT;
  const diagonal = gap / Math.SQRT2;
  const diagonalOver = over / Math.SQRT2;
  const v = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
  return [
    {
      axis: 'x',
      line: [v(-hx, -hy - gap, hz), v(hx, -hy - gap, hz)],
      extensions: [[v(-hx, -hy, hz), v(-hx, -hy - over, hz)], [v(hx, -hy, hz), v(hx, -hy - over, hz)]],
      label: v(0, -hy - gap, hz),
    },
    {
      axis: 'y',
      line: [v(hx + gap, -hy, hz), v(hx + gap, hy, hz)],
      extensions: [[v(hx, -hy, hz), v(hx + over, -hy, hz)], [v(hx, hy, hz), v(hx + over, hy, hz)]],
      label: v(hx + gap, 0, hz),
    },
    {
      axis: 'z',
      line: [v(hx + diagonal, -hy - diagonal, -hz), v(hx + diagonal, -hy - diagonal, hz)],
      extensions: [
        [v(hx, -hy, -hz), v(hx + diagonalOver, -hy - diagonalOver, -hz)],
        [v(hx, -hy, hz), v(hx + diagonalOver, -hy - diagonalOver, hz)],
      ],
      label: v(hx + diagonal, -hy - diagonal, 0),
    },
  ];
}

/** Quote 3D pronte da aggiungere alla scena, con etichette HTML e rilascio delle risorse. */
export interface MeasurementGuides {
  readonly group: Group;
  /** Mostra o nasconde linee ed etichette. */
  setVisible(visible: boolean): void;
  /** Aggiorna la risoluzione delle linee spesse dopo un ridimensionamento. */
  setResolution(width: number, height: number): void;
  /** Libera geometrie e materiali e rimuove le etichette dal DOM. */
  dispose(): void;
}

/**
 * Costruisce le quote: linee spesse colorate per asse (sempre visibili sopra il modello), linee
 * di richiamo, un bounding box tenue ed etichette in millimetri ancorate al centro di ogni quota.
 * `createLabel` crea l'elemento HTML dell'etichetta (iniettabile per i test senza DOM).
 */
export function createMeasurementGuides(
  size: Vector3,
  dimensions: HoldDimensions,
  createLabel: (axis: MeasureAxis, text: string) => HTMLElement,
): MeasurementGuides {
  const group = new Group();
  group.name = 'hold-measurements';
  const disposables: Array<{ dispose: () => void }> = [];
  const lineMaterials: LineMaterial[] = [];
  const labels: CSS2DObject[] = [];
  const values: Record<MeasureAxis, number> = { x: dimensions.widthMm, y: dimensions.heightMm, z: dimensions.depthMm };

  // Bounding box tenue per leggere l'ingombro misurato.
  const hx = size.x / 2;
  const hy = size.y / 2;
  const hz = size.z / 2;
  const corners = [
    [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
    [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
  ];
  const edges = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
  const boxGeometry = new BufferGeometry();
  boxGeometry.setAttribute('position', new Float32BufferAttribute(edges.flatMap((index) => corners[index]), 3));
  const boxMaterial = new LineBasicMaterial({ color: 0xdfe8e1, transparent: true, opacity: 0.22, depthTest: false });
  const box = new LineSegments(boxGeometry, boxMaterial);
  box.renderOrder = 9;
  group.add(box);
  disposables.push(boxGeometry, boxMaterial);

  for (const layout of dimensionLayouts(size)) {
    const color = MEASURE_AXIS_COLORS[layout.axis];
    const mainGeometry = new LineSegmentsGeometry().setPositions(layout.line.flatMap((point) => point.toArray()));
    const mainMaterial = new LineMaterial({ color, linewidth: 2.5, transparent: true, depthTest: false });
    const main = new LineSegments2(mainGeometry, mainMaterial);
    main.renderOrder = 11;
    const extensionGeometry = new LineSegmentsGeometry()
      .setPositions(layout.extensions.flatMap(([from, to]) => [...from.toArray(), ...to.toArray()]));
    const extensionMaterial = new LineMaterial({ color, linewidth: 1.25, transparent: true, opacity: 0.75, depthTest: false });
    const extension = new LineSegments2(extensionGeometry, extensionMaterial);
    extension.renderOrder = 10;
    group.add(main, extension);
    lineMaterials.push(mainMaterial, extensionMaterial);
    disposables.push(mainGeometry, mainMaterial, extensionGeometry, extensionMaterial);

    const label = new CSS2DObject(createLabel(layout.axis, formatMillimeters(values[layout.axis])));
    label.position.copy(layout.label);
    group.add(label);
    labels.push(label);
  }

  return {
    group,
    setVisible: (visible) => {
      group.visible = visible;
      // CSS2DRenderer non eredita la visibilita del gruppo: va impostata su ogni etichetta.
      labels.forEach((label) => { label.visible = visible; });
    },
    setResolution: (width, height) => {
      lineMaterials.forEach((material) => material.resolution.set(width, height));
    },
    dispose: () => {
      disposables.forEach((item) => item.dispose());
      labels.forEach((label) => {
        label.removeFromParent();
        (label.element as HTMLElement & { remove?: () => void }).remove?.();
      });
      group.removeFromParent();
    },
  };
}
