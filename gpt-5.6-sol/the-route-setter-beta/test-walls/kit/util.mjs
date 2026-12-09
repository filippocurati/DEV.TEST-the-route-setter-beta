// Utilita condivise del kit: vettori 3D come array [x,y,z], RNG con seed, colori, percorsi.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KIT_DIR = dirname(fileURLToPath(import.meta.url));
/** Radice `the-route-setter-beta` del worktree. */
export const REPO_DIR = resolve(KIT_DIR, '..', '..');
export const FRONTEND_DIR = resolve(REPO_DIR, 'source', 'frontend');

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a) => { const l = length(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const distance = (a, b) => length(sub(a, b));
export const lerp = (a, b, t) => add(a, scale(sub(b, a), t));
export const degToRad = (d) => (d * Math.PI) / 180;
export const radToDeg = (r) => (r * 180) / Math.PI;
export const round = (value, digits = 4) => Number(value.toFixed(digits));
export const roundVec = (a, digits = 4) => a.map((value) => round(value, digits));

/** Angolo in gradi fra due vettori. */
export function angleDeg(a, b) {
  return radToDeg(Math.acos(Math.max(-1, Math.min(1, dot(normalize(a), normalize(b))))));
}

/** Ruota il vettore `v` col quaternione `[x,y,z,w]`. */
export function rotateByQuaternion(v, [x, y, z, w]) {
  const t = scale(cross([x, y, z], v), 2);
  return add(add(v, scale(t, w)), cross([x, y, z], t));
}

/** RNG deterministico (mulberry32): stesso seed, stessa sequenza. */
export function createRng(seed = 1) {
  let state = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => Math.floor(min + (max - min + 1) * next()),
    pick: (items) => items[Math.floor(next() * items.length)],
  };
}

export function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

/** '#rrggbb' sRGB -> [r,g,b] lineare (come richiesto da baseColorFactor). */
export function hexToLinear(hex) {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const c = channel / 255;
    return round(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4, 5);
  });
}

export const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
