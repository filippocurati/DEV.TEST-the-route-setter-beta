import { describe, expect, it } from 'vitest';
import {
  applyHoldSmoothing,
  decodeReconMesh,
  edgeAngleDeg,
  fineThreshold,
  prepareHoldSmoothing,
  protectedEdgeVertices,
  smoothingScaleMm,
} from '../src/holds/holdSmoothing';
import { eraserPreviewTriangles, filterIndex, pointsInStrokes, strokeContains, trianglesInStrokes, type BrushStroke } from '../src/holds/strokes';
import { previewKey } from '../src/holds/review';
import type { HoldSummary } from '../src/api/types';
import parityData from '../../tests/shared/hold-smoothing-parity.json';

/** Dati condivisi con il test C# (HoldSmoothingTests.MatchesTheSharedParityData). */
interface ParityCase {
  name: string;
  fixedBelowZMm: number;
  level: number;
  edgeSensitivity: number;
  strokes: BrushStroke[] | null;
  positionsF32: string;
  trianglesU32: string;
  edgeVertices: number;
  trianglesInStrokes: number[] | null;
  expectedF32: string | null;
  metrics: Record<string, number | string>;
}

const parity = parityData as unknown as { cases: ParityCase[] };

function bits(values: Float32Array): Uint32Array {
  return new Uint32Array(values.buffer, values.byteOffset, values.length);
}

describe('levigatura della presa: parità con C#', () => {
  it('ha i casi condivisi', () => {
    expect(parity.cases.length).toBeGreaterThanOrEqual(4);
  });

  for (const testCase of parity.cases) {
    it(`${testCase.name}: stesse posizioni al bit, stessi spigoli e stesse misure`, () => {
      const { positions, triangles } = decodeReconMesh({ positionsF32: testCase.positionsF32, trianglesU32: testCase.trianglesU32 });
      const started = performance.now();
      const context = prepareHoldSmoothing(positions, triangles, testCase.fixedBelowZMm);
      const prepared = performance.now();
      const result = applyHoldSmoothing(context, { level: testCase.level, edgeSensitivity: testCase.edgeSensitivity, strokes: testCase.strokes ?? undefined });
      const finished = performance.now();
      console.log(
        `${testCase.name}: ${positions.length / 3} vertici, ${triangles.length / 3} triangoli; preparazione ${(prepared - started).toFixed(1)} ms, levigatura ${(finished - prepared).toFixed(1)} ms`,
      );

      const edges = protectedEdgeVertices(context, testCase.edgeSensitivity);
      // I vertici d'ingresso qui non hanno doppioni: il conteggio per vertice coincide con quello dei vertici fusi.
      expect(edges.reduce((sum, value) => sum + value, 0)).toBe(testCase.edgeVertices);

      if (testCase.expectedF32 === null) {
        expect(result.positions).toBeNull();
      } else {
        const expected = new Float32Array(decodeReconMesh({ positionsF32: testCase.expectedF32, trianglesU32: '' }).positions);
        expect(result.positions).not.toBeNull();
        const actualBits = bits(result.positions!);
        const expectedBits = bits(expected);
        let different = 0;
        for (let i = 0; i < expectedBits.length; i++) if (actualBits[i] !== expectedBits[i]) different++;
        expect(different).toBe(0);
      }

      const m = result.metrics;
      for (const key of ['level', 'edgeSensitivity', 'vertices', 'freeVertices', 'edgeVertices', 'baseVertices', 'maskedVertices', 'solverIterations'] as const) {
        expect(m[key], key).toBe(testCase.metrics[key]);
      }
      for (const key of ['scaleMm', 'edgeAngleDeg', 'rmsDisplacementMm', 'rmsDisplacementFreeMm', 'maxDisplacementMm', 'volumeBeforeMm3', 'volumeFilteredMm3', 'volumeAfterMm3', 'volumeChangePercent'] as const) {
        expect(m[key], key).toBeCloseTo(testCase.metrics[key] as number, 2);
      }
      expect(m.notice).toBe(testCase.metrics.notice);

      if (testCase.trianglesInStrokes) {
        const removed = trianglesInStrokes(positions, triangles, testCase.strokes!);
        const indices: number[] = [];
        removed.forEach((value, index) => value && indices.push(index));
        expect(indices).toEqual(testCase.trianglesInStrokes);
      }
    });
  }
});

describe('levigatura della presa: scala e soglie', () => {
  it('segue i punti della scala', () => {
    expect(smoothingScaleMm(0)).toBe(0);
    expect(smoothingScaleMm(1)).toBe(1.5);
    expect(smoothingScaleMm(25)).toBe(4);
    expect(smoothingScaleMm(50)).toBe(8);
    expect(smoothingScaleMm(62)).toBeCloseTo(12.8, 10);
    expect(smoothingScaleMm(75)).toBe(18);
    expect(smoothingScaleMm(100)).toBe(40);
    expect(fineThreshold(50)).toBeCloseTo(0.115, 12);
    expect(edgeAngleDeg(50)).toBeCloseTo(42.7, 1);
  });

  it('rifiuta livelli e sensibilità fuori dai limiti', () => {
    const { positions, triangles } = decodeReconMesh({ positionsF32: parity.cases[0].positionsF32, trianglesU32: parity.cases[0].trianglesU32 });
    const context = prepareHoldSmoothing(positions, triangles, 1);
    expect(() => applyHoldSmoothing(context, { level: 101 })).toThrow(RangeError);
    expect(() => applyHoldSmoothing(context, { level: 10, edgeSensitivity: 101 })).toThrow(RangeError);
    expect(applyHoldSmoothing(context, { level: 0 }).positions).toBeNull();
  });
});

describe('tratti (gomma e area)', () => {
  const stroke: BrushStroke = { id: 'g1', radiusMm: 2, points: [[0, 0, 0], [10, 0, 0]] };

  it('il volume del tratto è l’unione delle capsule', () => {
    expect(strokeContains(stroke, 5, 1.9, 0)).toBe(true);
    expect(strokeContains(stroke, 5, 2.1, 0)).toBe(false);
    expect(strokeContains(stroke, 11.9, 0, 0)).toBe(true);
    expect(strokeContains(stroke, -2.1, 0, 0)).toBe(false);
    const dot: BrushStroke = { radiusMm: 1, points: [[1, 1, 1]] };
    expect(strokeContains(dot, 1, 1, 1.99)).toBe(true);
    expect(strokeContains(dot, 1, 1, 2.01)).toBe(false);
  });

  it('la griglia dà lo stesso risultato della prova diretta, anche lontano dall’origine e con il tipo', () => {
    const points: number[] = [];
    for (let i = 0; i < 4000; i++) points.push(Math.sin(i) * 30 - 5, Math.cos(i * 1.3) * 30 + 2, ((i * 7) % 40) - 20);
    const strokes: BrushStroke[] = [
      { id: 'm1', kind: 'leviga', radiusMm: 6, points: [[-20, 0, 0], [0, 10, 5], [15, -5, -3]] },
      { id: 'm2', kind: 'proteggi', radiusMm: 3.5, points: [[4, 4, 4]] },
    ];
    const all = pointsInStrokes(points, strokes);
    const smooth = pointsInStrokes(points, strokes, 'leviga');
    for (let i = 0; i < points.length / 3; i++) {
      const [x, y, z] = [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];
      expect(all[i]).toBe(strokes.some((s) => strokeContains(s, x, y, z)) ? 1 : 0);
      expect(smooth[i]).toBe(strokeContains(strokes[0], x, y, z) ? 1 : 0);
    }
  });

  it('toglie i triangoli con un vertice o il baricentro dentro e filtra l’indice', () => {
    // Striscia di triangoli lungo X; il tratto tocca solo il baricentro del triangolo grande.
    const positions = new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, 20, 0, 0, 20, 10, 0]);
    const index = new Uint32Array([0, 1, 2, 1, 3, 4]);
    const centroid: BrushStroke = { radiusMm: 0.5, points: [[10 / 3, 10 / 3, 0]] };
    expect(Array.from(trianglesInStrokes(positions, index, [centroid]))).toEqual([1, 0]);
    const vertex: BrushStroke = { radiusMm: 0.5, points: [[20, 0, 0]] };
    expect(Array.from(trianglesInStrokes(positions, index, [vertex]))).toEqual([0, 1]);
    expect(Array.from(filterIndex(index, [0, 1]))).toEqual([0, 1, 2]);
    expect(Array.from(trianglesInStrokes(positions, index, []))).toEqual([0, 0]);
  });

  it('l’anteprima toglie anche la base sotto la parte cancellata, non quella sotto la presa', () => {
    // Presa: ripiano a Z = 10 su x 0–20; scaglia: ventaglio a Z = 3 su x 20–30; base a Z = 0 sotto entrambe.
    const positions = new Float32Array([
      0, 0, 10, 20, 0, 10, 20, 10, 10, 0, 10, 10, // 0–3 ripiano della presa
      0, 0, 0, 20, 0, 0, 20, 10, 0, 0, 10, 0, // 4–7 base della presa
      20, 0, 3, 30, 0, 3, 30, 10, 3, 20, 10, 3, 25, 5, 3, // 8–12 scaglia (12 = centro)
      20, 0, 0, 30, 0, 0, 30, 10, 0, 20, 10, 0, // 13–16 base della scaglia
    ]);
    const index = new Uint32Array([
      0, 1, 2, 0, 2, 3, // ripiano
      4, 6, 5, 4, 7, 6, // base della presa
      8, 9, 12, 9, 10, 12, 10, 11, 12, 11, 8, 12, // scaglia
      13, 15, 14, 13, 16, 15, // base della scaglia
    ]);
    const strokes: BrushStroke[] = [{ id: 'g1', radiusMm: 2.5, points: [[25, 5, 4]] }];
    expect(Array.from(trianglesInStrokes(positions, index, strokes))).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 0, 0]);
    expect(Array.from(eraserPreviewTriangles(positions, index, strokes))).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
    // Un tratto in pianta sopra la base della presa, ma con il ripiano ancora sopra: la base resta.
    const over: BrushStroke[] = [{ id: 'g2', radiusMm: 3, points: [[12, 4, 4]] }];
    expect(Array.from(eraserPreviewTriangles(positions, index, over))).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('chiave dell’anteprima', () => {
  const base = { version: 'v7', zones: null } as unknown as Pick<HoldSummary, 'version' | 'zones'>;

  it('non cambia per le prese senza levigatura della presa', () => {
    expect(previewKey(base)).toBe('v7');
    expect(previewKey({ ...base, shapeSmoothing: null })).toBe('v7');
    expect(previewKey({ ...base, shapeSmoothing: { level: 0, scaleMm: 0, edgeSensitivity: 50, strokes: 0, key: '' } })).toBe('v7');
  });

  it('cambia con la chiave della levigatura', () => {
    expect(previewKey({ ...base, shapeSmoothing: { level: 40, scaleMm: 6.4, edgeSensitivity: 50, strokes: 0, key: 'abc123' } })).toBe('v7-sabc123');
  });
});
