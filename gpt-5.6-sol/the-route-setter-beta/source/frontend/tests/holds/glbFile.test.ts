import { describe, expect, it } from 'vitest';
import { checkGlbFile, holdNameFromFile } from '../../src/holds/glbFile';

/** Crea un candidato file con il contenuto indicato e dimensione eventualmente dichiarata. */
function candidate(name: string, bytes: Uint8Array, size = bytes.byteLength) {
  const blob = new Blob([bytes]);
  return { name, size, slice: (start?: number, end?: number) => blob.slice(start, end) };
}

const glbHeader = new Uint8Array(32);
glbHeader.set([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]);

describe('validazione client dei file GLB', () => {
  it('accetta un file .glb con magic glTF', async () => {
    await expect(checkGlbFile(candidate('Presa.GLB', glbHeader))).resolves.toEqual({ ok: true });
  });

  it.each([
    ['presa.gltf', glbHeader, undefined, 'estensione'],
    ['presa.glb.exe', glbHeader, undefined, 'estensione'],
    ['vuoto.glb', new Uint8Array(0), undefined, 'vuoto'],
    ['enorme.glb', glbHeader, 50 * 1024 * 1024 + 1, 'troppo grande'],
    ['finto.glb', new Uint8Array(32).fill(1), undefined, 'intestazione glTF'],
  ])('rifiuta %s', async (name, bytes, size, reason) => {
    const result = await checkGlbFile(candidate(name, bytes, size));
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.reason).toContain(reason);
  });

  it('deriva il nome della presa dal file', () => {
    expect(holdNameFromFile('Tacca grande.glb')).toBe('Tacca grande');
    expect(holdNameFromFile('svasa.GLB')).toBe('svasa');
  });
});
