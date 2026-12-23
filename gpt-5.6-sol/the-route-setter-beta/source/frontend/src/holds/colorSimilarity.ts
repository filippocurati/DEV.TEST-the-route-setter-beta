/**
 * Somiglianza tra colori per il controllo delle prese aggiunte a un set e per il filtro colore
 * dell'anagrafica. I colori `#RRGGBB` (sRGB) vengono convertiti in CIELAB (illuminante D65) e
 * confrontati con la formula CIEDE2000 (ΔE00).
 *
 * Il confronto applicativo usa un peso della luminosita ridotto (`kL` = 2): il colore rilevato di
 * una presa reale e spesso piu scuro di quello nominale per ombre, texture e vertex color di
 * occlusione, mentre per distinguere il "giallo" dal "rosso" conta soprattutto la tinta.
 */

/** Terna RGB con componenti in [0, 1]. */
export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** Colore nello spazio CIELAB. */
export interface Lab {
  readonly l: number;
  readonly a: number;
  readonly b: number;
}

/** Fattori parametrici di CIEDE2000 (1 = condizioni di riferimento). */
export interface DeltaEWeights {
  readonly kL?: number;
  readonly kC?: number;
  readonly kH?: number;
}

/** Peso della luminosita usato in tutti i confronti applicativi tra colori di prese e set. */
export const HOLD_COLOR_LIGHTNESS_WEIGHT = 2;

/**
 * Distanza massima (ΔE00 con kL = 2) entro cui il colore rilevato di una presa e considerato
 * "in linea" con il colore del set. Calibrata sui modelli reali: le prese dimostrative coincidono
 * con il colore del proprio set (ΔE 0) e distano almeno 34 dagli altri set demo; le prese
 * scansionate distano dal set della stessa tinta da 1,4 (giallo) a 17,2 (blu petrolio), mentre una
 * presa viola dista 23,7 dal blu e una presa grigia almeno 26,6 da ogni set: la soglia sta nel mezzo.
 */
export const HOLD_COLOR_MATCH_THRESHOLD = 20;

/** Tolleranza predefinita del filtro colore dell'anagrafica (stessa scala e taratura del controllo). */
export const COLOR_FILTER_DEFAULT_TOLERANCE = 20;
/** Tolleranza minima e massima selezionabili nel filtro colore. */
export const COLOR_FILTER_MIN_TOLERANCE = 5;
export const COLOR_FILTER_MAX_TOLERANCE = 50;

const HEX_PATTERN = /^#?([0-9a-f]{6})$/i;
/** Bianco di riferimento D65 (Y normalizzato a 1). */
const WHITE_D65 = { x: 0.95047, y: 1, z: 1.08883 };
const LAB_EPSILON = 216 / 24389;
const LAB_KAPPA = 24389 / 27;

/** Interpreta un colore `#RRGGBB` (o `RRGGBB`) in componenti sRGB [0, 1]; null se non valido. */
export function parseHexColor(hex: string): Rgb | null {
  const match = HEX_PATTERN.exec(typeof hex === 'string' ? hex.trim() : '');
  if (!match) return null;
  const value = Number.parseInt(match[1], 16);
  return { r: ((value >> 16) & 0xff) / 255, g: ((value >> 8) & 0xff) / 255, b: (value & 0xff) / 255 };
}

/** Converte componenti sRGB [0, 1] nel formato `#RRGGBB` maiuscolo, con saturazione ai limiti. */
export function rgbToHex(rgb: Rgb): string {
  const channel = (value: number): string => Math.round(Math.min(1, Math.max(0, value)) * 255)
    .toString(16).padStart(2, '0');
  return `#${channel(rgb.r)}${channel(rgb.g)}${channel(rgb.b)}`.toUpperCase();
}

/** Converte una componente sRGB codificata in intensita lineare. */
export function srgbToLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** Converte un'intensita lineare nella componente sRGB codificata. */
export function linearToSrgb(value: number): number {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

/** Converte un colore lineare in `#RRGGBB` sRGB. */
export function linearRgbToHex(rgb: Rgb): string {
  return rgbToHex({ r: linearToSrgb(rgb.r), g: linearToSrgb(rgb.g), b: linearToSrgb(rgb.b) });
}

/** Converte componenti sRGB [0, 1] in CIELAB (D65, osservatore 2°). */
export function rgbToLab(rgb: Rgb): Lab {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / WHITE_D65.x;
  const y = (0.2126729 * r + 0.7151522 * g + 0.072175 * b) / WHITE_D65.y;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / WHITE_D65.z;
  const f = (t: number): number => (t > LAB_EPSILON ? Math.cbrt(t) : (LAB_KAPPA * t + 16) / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

/** Converte un colore `#RRGGBB` in CIELAB; null se il testo non e un colore valido. */
export function hexToLab(hex: string): Lab | null {
  const rgb = parseHexColor(hex);
  return rgb ? rgbToLab(rgb) : null;
}

/** Converte gradi in radianti. */
function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Converte radianti in gradi nell'intervallo [0, 360). */
function degrees(value: number): number {
  const result = (value * 180) / Math.PI;
  return result < 0 ? result + 360 : result;
}

/**
 * Differenza di colore CIEDE2000 (Sharma, Wu, Dalal 2005). Con i pesi predefiniti riproduce i
 * valori di riferimento pubblicati; `kL` > 1 riduce il peso delle differenze di luminosita.
 */
export function deltaE2000(first: Lab, second: Lab, weights: DeltaEWeights = {}): number {
  const kL = weights.kL ?? 1;
  const kC = weights.kC ?? 1;
  const kH = weights.kH ?? 1;
  const c1 = Math.hypot(first.a, first.b);
  const c2 = Math.hypot(second.a, second.b);
  const meanC = (c1 + c2) / 2;
  const meanC7 = meanC ** 7;
  const g = 0.5 * (1 - Math.sqrt(meanC7 / (meanC7 + 25 ** 7)));
  const a1 = (1 + g) * first.a;
  const a2 = (1 + g) * second.a;
  const c1p = Math.hypot(a1, first.b);
  const c2p = Math.hypot(a2, second.b);
  const h1p = c1p === 0 ? 0 : degrees(Math.atan2(first.b, a1));
  const h2p = c2p === 0 ? 0 : degrees(Math.atan2(second.b, a2));

  const deltaL = second.l - first.l;
  const deltaC = c2p - c1p;
  let deltaHue = 0;
  if (c1p * c2p !== 0) {
    deltaHue = h2p - h1p;
    if (deltaHue > 180) deltaHue -= 360;
    else if (deltaHue < -180) deltaHue += 360;
  }
  const deltaH = 2 * Math.sqrt(c1p * c2p) * Math.sin(radians(deltaHue / 2));

  const meanL = (first.l + second.l) / 2;
  const meanCp = (c1p + c2p) / 2;
  let meanH = h1p + h2p;
  if (c1p * c2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) meanH = (h1p + h2p) / 2;
    else meanH = h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2;
  }
  const t = 1
    - 0.17 * Math.cos(radians(meanH - 30))
    + 0.24 * Math.cos(radians(2 * meanH))
    + 0.32 * Math.cos(radians(3 * meanH + 6))
    - 0.2 * Math.cos(radians(4 * meanH - 63));
  const deltaTheta = 30 * Math.exp(-(((meanH - 275) / 25) ** 2));
  const meanCp7 = meanCp ** 7;
  const rc = 2 * Math.sqrt(meanCp7 / (meanCp7 + 25 ** 7));
  const meanL50 = (meanL - 50) ** 2;
  const sl = 1 + (0.015 * meanL50) / Math.sqrt(20 + meanL50);
  const sc = 1 + 0.045 * meanCp;
  const sh = 1 + 0.015 * meanCp * t;
  const rt = -Math.sin(radians(2 * deltaTheta)) * rc;
  const termL = deltaL / (kL * sl);
  const termC = deltaC / (kC * sc);
  const termH = deltaH / (kH * sh);
  return Math.sqrt(termL ** 2 + termC ** 2 + termH ** 2 + rt * termC * termH);
}

/**
 * Distanza percettiva tra due colori `#RRGGBB` usata dall'applicazione (ΔE00 con kL = 2).
 * Restituisce `Infinity` se uno dei due colori non e valido.
 */
export function holdColorDistance(firstHex: string, secondHex: string): number {
  const first = hexToLab(firstHex);
  const second = hexToLab(secondHex);
  if (!first || !second) return Number.POSITIVE_INFINITY;
  return deltaE2000(first, second, { kL: HOLD_COLOR_LIGHTNESS_WEIGHT });
}

/** Indica se il colore rilevato di una presa e indicativamente in linea con il colore del set. */
export function isHoldColorInLine(holdHex: string, setHex: string, threshold = HOLD_COLOR_MATCH_THRESHOLD): boolean {
  return holdColorDistance(holdHex, setHex) <= threshold;
}
