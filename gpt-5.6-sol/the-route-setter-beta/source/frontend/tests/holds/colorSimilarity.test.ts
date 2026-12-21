import { describe, expect, it } from 'vitest';
import {
  COLOR_FILTER_DEFAULT_TOLERANCE, deltaE2000, hexToLab, holdColorDistance, HOLD_COLOR_MATCH_THRESHOLD, isHoldColorInLine,
  linearRgbToHex, linearToSrgb, parseHexColor, rgbToHex, srgbToLinear,
} from '../../src/holds/colorSimilarity';

describe('conversioni di colore', () => {
  it('interpreta e serializza #RRGGBB', () => {
    expect(parseHexColor('#FF8000')).toEqual({ r: 1, g: 128 / 255, b: 0 });
    expect(parseHexColor('ff8000')).not.toBeNull();
    expect(parseHexColor('#FF800')).toBeNull();
    expect(parseHexColor('rosso')).toBeNull();
    expect(rgbToHex({ r: 1, g: 128 / 255, b: 0 })).toBe('#FF8000');
    expect(rgbToHex({ r: 2, g: -1, b: 0.5 })).toBe('#FF0080');
  });

  it('linearizza e ricodifica sRGB in modo reversibile', () => {
    for (const value of [0, 0.02, 0.04045, 0.2, 0.5, 0.8, 1]) {
      expect(linearToSrgb(srgbToLinear(value))).toBeCloseTo(value, 6);
    }
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 3);
    expect(linearRgbToHex({ r: srgbToLinear(128 / 255), g: 0, b: 1 })).toBe('#8000FF');
  });

  it('converte in CIELAB D65 con i valori di riferimento', () => {
    const white = hexToLab('#FFFFFF')!;
    expect(white.l).toBeCloseTo(100, 2);
    expect(Math.abs(white.a)).toBeLessThan(0.01);
    expect(Math.abs(white.b)).toBeLessThan(0.01);
    const red = hexToLab('#FF0000')!;
    expect(red.l).toBeCloseTo(53.24, 1);
    expect(red.a).toBeCloseTo(80.09, 1);
    expect(red.b).toBeCloseTo(67.2, 1);
    expect(hexToLab('#000000')).toMatchObject({ l: 0 });
    expect(hexToLab('nero')).toBeNull();
  });
});

describe('CIEDE2000', () => {
  // Coppie di riferimento di Sharma, Wu e Dalal (2005), con kL = kC = kH = 1.
  it.each([
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[50, 2.5, 0], [61, -5, 29], 22.8977],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ])('ΔE00(%j, %j) = %d', (first, second, expected) => {
    const lab = ([l, a, b]: number[]) => ({ l, a, b });
    expect(deltaE2000(lab(first), lab(second))).toBeCloseTo(expected, 4);
    expect(deltaE2000(lab(second), lab(first))).toBeCloseTo(expected, 4);
  });

  it('con kL = 2 pesa meno la sola differenza di luminosita', () => {
    const light = { l: 60, a: 40, b: 30 };
    const dark = { l: 40, a: 40, b: 30 };
    expect(deltaE2000(light, dark, { kL: 2 })).toBeCloseTo(deltaE2000(light, dark) / 2, 6);
    expect(holdColorDistance('#D92B2B', '#D92B2B')).toBe(0);
    expect(holdColorDistance('#D92B2B', 'non-colore')).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('soglie calibrate sulle prese reali', () => {
  // Colori dei set demo e colori rilevati (albedo medio pesato per area) dai GLB reali.
  const sets = { giallo: '#F2C200', rosso: '#D92B2B', blu: '#2D6FD6', verde: '#2FA84F' } as const;
  const scanned = {
    hold1Grigia: '#A4A4A4', hold3Verde: '#57AD2B', hold4Blu: '#2A9AC0', hold5Gialla: '#FFCC00',
    hold6Azzurra: '#2FB0B4', hold7Rossa: '#C0102A', hold8Viola: '#6A2E8E',
  };

  it('le prese demo sono in linea con il proprio set e generano avviso con gli altri', () => {
    // Le prese demo hanno l'albedo uguale al colore del proprio set.
    for (const [own, ownColor] of Object.entries(sets)) {
      expect(isHoldColorInLine(ownColor, ownColor)).toBe(true);
      for (const [other, otherColor] of Object.entries(sets)) {
        if (other === own) continue;
        expect(holdColorDistance(ownColor, otherColor)).toBeGreaterThan(HOLD_COLOR_MATCH_THRESHOLD + 10);
        expect(isHoldColorInLine(ownColor, otherColor)).toBe(false);
      }
    }
  });

  it('le prese scansionate sono in linea solo col set della stessa tinta', () => {
    expect(isHoldColorInLine(scanned.hold5Gialla, sets.giallo)).toBe(true);
    expect(isHoldColorInLine(scanned.hold7Rossa, sets.rosso)).toBe(true);
    expect(isHoldColorInLine(scanned.hold3Verde, sets.verde)).toBe(true);
    expect(isHoldColorInLine(scanned.hold4Blu, sets.blu)).toBe(true);
    for (const color of Object.values(sets)) {
      expect(isHoldColorInLine(scanned.hold1Grigia, color)).toBe(false);
      expect(isHoldColorInLine(scanned.hold8Viola, color)).toBe(false);
      expect(isHoldColorInLine(scanned.hold6Azzurra, color)).toBe(false);
    }
    expect(isHoldColorInLine(scanned.hold7Rossa, sets.giallo)).toBe(false);
    expect(isHoldColorInLine(scanned.hold5Gialla, sets.verde)).toBe(false);
  });

  it('tollera una presa in ombra della stessa tinta', () => {
    // Stesso giallo del set con luminosita ridotta di circa un quarto.
    expect(isHoldColorInLine('#B89300', sets.giallo)).toBe(true);
    expect(COLOR_FILTER_DEFAULT_TOLERANCE).toBe(HOLD_COLOR_MATCH_THRESHOLD);
  });
});
