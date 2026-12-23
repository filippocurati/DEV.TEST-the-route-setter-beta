/** Formato dell'impronta prodotta dal backend nel campo `sourceHash` del collider. */
const SOURCE_HASH_PATTERN = /^sha256:[a-f\d]{64}$/i;

/**
 * Esito del confronto fra il GLB ricevuto e il collider: `match` coerenti, `mismatch` diversi
 * (o impronta del collider non valida), `unverifiable` impronta non calcolabile nel browser.
 */
export type ModelFingerprintCheck = 'match' | 'mismatch' | 'unverifiable';

/**
 * Calcola l'impronta dei byte del GLB nello stesso formato del backend
 * (`sha256:` seguito dall'esadecimale minuscolo dello SHA-256 dell'intero file).
 * Restituisce null se `crypto.subtle` non e disponibile (contesto non sicuro, es. http su indirizzo di rete)
 * o se il calcolo fallisce: la verifica viene allora saltata senza bloccare l'uso.
 */
export async function computeModelFingerprint(bytes: ArrayBuffer): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== 'function') return null;
  try {
    const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
    return `sha256:${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  } catch {
    return null;
  }
}

/** Confronta l'impronta del GLB ricevuto con il `sourceHash` dichiarato dal collider, senza distinzione di maiuscole. */
export function compareModelFingerprint(actual: string | null, expected: string): ModelFingerprintCheck {
  if (actual === null) return 'unverifiable';
  if (!SOURCE_HASH_PATTERN.test(expected) || !SOURCE_HASH_PATTERN.test(actual)) return 'mismatch';
  return actual.toLowerCase() === expected.toLowerCase() ? 'match' : 'mismatch';
}

let unverifiableNoticeTaken = false;

/**
 * Restituisce true soltanto alla prima richiesta della sessione della pagina: la mancanza di
 * `crypto.subtle` viene segnalata una volta sola e non a ogni presa caricata.
 */
export function takeUnverifiableNotice(): boolean {
  if (unverifiableNoticeTaken) return false;
  unverifiableNoticeTaken = true;
  return true;
}
