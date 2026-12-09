import { describe, expect, it } from 'vitest';
import {
  computeSpawnBackoff, createSpawnCandidateOffsets, createViewSpawnOffsets, findFirstAvailableSpawn,
} from '../../src/scene/spawnCandidates';

describe('candidati spawn deterministici', () => {
  it('parte dal centro e visita cardinali e diagonali in ordine stabile', () => {
    const candidates = createSpawnCandidateOffsets({ halfWidth: 0.6, halfHeight: 0.6, step: 0.3, margin: 0 });

    expect(candidates.slice(0, 9).map((point) => point.toArray())).toEqual([
      [0, 0],
      [0, 0.3],
      [0.3, 0],
      [0, -0.3],
      [-0.3, 0],
      [0.3, 0.3],
      [0.3, -0.3],
      [-0.3, -0.3],
      [-0.3, 0.3],
    ]);
  });

  it('limita tutti i candidati al bounding frontale esteso dal margine', () => {
    const candidates = createSpawnCandidateOffsets({ halfWidth: 0.45, halfHeight: 0.75, step: 0.3, margin: 0.3 });

    expect(candidates.every((point) => Math.abs(point.x) <= 0.75 && Math.abs(point.y) <= 1.05)).toBe(true);
    expect(new Set(candidates.map((point) => point.toArray().join(','))).size).toBe(candidates.length);
  });

  it('rifiuta configurazioni non valide', () => {
    expect(() => createSpawnCandidateOffsets({ halfWidth: 1, halfHeight: 1, step: 0 })).toThrow(
      'Configurazione griglia spawn non valida.',
    );
  });

  it('seleziona il primo libero e restituisce null solo dopo esaurimento', () => {
    const candidates = ['center', 'up', 'right'];

    expect(findFirstAvailableSpawn(candidates, (candidate) => candidate === 'right')).toEqual({
      candidate: 'right',
      index: 2,
    });
    expect(findFirstAvailableSpawn(candidates, () => false)).toBeNull();
  });

  it.each([
    // [distanza camera-parete, raggio presa, arretramento atteso]
    [7, 0.07, 2],
    [3, 0.07, 1.2],
    [1, 0.02, 0.4],
    [1, 0.5, 0.55],
    [0.3, 0.28, 0.24],
  ])('arretra lo spawn verso la camera: distanza %s m, raggio %s m', (cameraDistance, holdRadius, expected) => {
    const backoff = computeSpawnBackoff(cameraDistance, holdRadius);
    expect(backoff).toBeCloseTo(expected, 9);
    // Mai dietro la camera e mai oltre 2 m dalla parete.
    expect(backoff).toBeLessThan(cameraDistance);
    expect(backoff).toBeLessThanOrEqual(2);
  });

  it('limita i candidati all area inquadrata con passo adattato alla vista', () => {
    const near = createViewSpawnOffsets(0.4, 0.25);
    expect(near[0].toArray()).toEqual([0, 0]);
    expect(near.length).toBeGreaterThan(8);
    expect(near.every((point) => Math.abs(point.x) <= 0.32 + 1e-9 && Math.abs(point.y) <= 0.2 + 1e-9)).toBe(true);
    expect(near[1].length()).toBeCloseTo(0.1, 9);

    const far = createViewSpawnOffsets(3, 2);
    expect(far[1].length()).toBeCloseTo(0.3, 9);
    expect(far.every((point) => Math.abs(point.x) <= 2.4 + 1e-9 && Math.abs(point.y) <= 1.6 + 1e-9)).toBe(true);
    expect(createViewSpawnOffsets(0, 0)).toHaveLength(1);
  });
});
