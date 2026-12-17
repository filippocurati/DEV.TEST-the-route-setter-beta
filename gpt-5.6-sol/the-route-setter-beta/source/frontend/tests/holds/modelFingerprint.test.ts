import { afterEach, describe, expect, it, vi } from 'vitest';
import { compareModelFingerprint, computeModelFingerprint } from '../../src/holds/modelFingerprint';

/** SHA-256 di "abc" (vettore FIPS 180-2), nel formato `sourceHash` del backend: esadecimale minuscolo. */
const ABC_HASH = 'sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
/** SHA-256 del contenuto vuoto. */
const EMPTY_HASH = 'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const abc = (): ArrayBuffer => new TextEncoder().encode('abc').buffer;

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('impronta del modello GLB', () => {
  it('calcola lo SHA-256 dei byte nello stesso formato del sourceHash del backend', async () => {
    expect(await computeModelFingerprint(abc())).toBe(ABC_HASH);
    expect(await computeModelFingerprint(new ArrayBuffer(0))).toBe(EMPTY_HASH);
  });

  it('riconosce impronte corrispondenti anche con esadecimale maiuscolo', async () => {
    const fingerprint = await computeModelFingerprint(abc());
    expect(compareModelFingerprint(fingerprint, ABC_HASH)).toBe('match');
    expect(compareModelFingerprint(fingerprint, `sha256:${ABC_HASH.slice(7).toUpperCase()}`)).toBe('match');
  });

  it('segnala come diversi modelli con byte differenti', async () => {
    const fingerprint = await computeModelFingerprint(new TextEncoder().encode('abd').buffer);
    expect(compareModelFingerprint(fingerprint, ABC_HASH)).toBe('mismatch');
    expect(compareModelFingerprint(await computeModelFingerprint(abc()), EMPTY_HASH)).toBe('mismatch');
  });

  it.each(['', 'sha256:', 'sha256:test', `sha1:${'a'.repeat(40)}`, `sha256:${'a'.repeat(63)}`, `sha256:${'g'.repeat(64)}`, 'a'.repeat(64)])(
    'non considera mai coerente un sourceHash in formato non valido: %j',
    (expected) => {
      expect(compareModelFingerprint(`sha256:${'a'.repeat(64)}`, expected)).toBe('mismatch');
      expect(compareModelFingerprint(expected, expected)).toBe('mismatch');
    },
  );

  it('senza crypto.subtle restituisce null e il confronto risulta non verificabile', async () => {
    vi.stubGlobal('crypto', {});
    expect(await computeModelFingerprint(abc())).toBeNull();
    vi.stubGlobal('crypto', undefined);
    expect(await computeModelFingerprint(abc())).toBeNull();
    expect(compareModelFingerprint(null, ABC_HASH)).toBe('unverifiable');
  });

  it('tratta come non verificabile un calcolo che fallisce', async () => {
    vi.stubGlobal('crypto', { subtle: { digest: () => Promise.reject(new Error('NotSupported')) } });
    expect(await computeModelFingerprint(abc())).toBeNull();
  });

  it('concede la segnalazione di verifica non disponibile una sola volta per pagina', async () => {
    vi.resetModules();
    const { takeUnverifiableNotice } = await import('../../src/holds/modelFingerprint');
    expect(takeUnverifiableNotice()).toBe(true);
    expect(takeUnverifiableNotice()).toBe(false);
    expect(takeUnverifiableNotice()).toBe(false);
  });
});
