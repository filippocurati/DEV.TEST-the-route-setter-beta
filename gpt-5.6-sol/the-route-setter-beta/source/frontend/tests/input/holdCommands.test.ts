import { describe, expect, it } from 'vitest';
import {
  ROTATION_STEP_RADIANS,
  TRANSLATION_STEP_METERS,
} from '../../src/input/holdCommands';

describe('comandi hold', () => {
  it('definisce passi esatti per gli handle mouse', () => {
    expect(TRANSLATION_STEP_METERS).toBe(0.01);
    expect(ROTATION_STEP_RADIANS).toBeCloseTo(Math.PI / 180);
  });
});
