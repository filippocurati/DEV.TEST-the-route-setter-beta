import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteHold, uploadHold } from '../../src/api/holdSetApi';
import { invalidateHoldPreview, resetPreviewVersions, versionedPreviewUrl } from '../../src/holds/previewVersions';

const previewUrl = '/api/hold-sets/set-rosso/holds/Hold1/preview';
const hold = {
  id: 'Hold1', name: 'Tacca', previewUrl, modelUrl: '/api/hold-sets/set-rosso/holds/Hold1/model', colliderUrl: null,
  colliderStatus: 'Pending', optionalAssetUrls: [], colliderFailureReason: null, type: 'tacca', anchoring: 'viti', color: null,
};

afterEach(() => {
  vi.unstubAllGlobals();
  resetPreviewVersions();
});

describe('versioni delle anteprime delle prese', () => {
  it('lascia invariato l URL finché l anteprima non cambia nella sessione', () => {
    expect(versionedPreviewUrl(previewUrl)).toBe(previewUrl);
    // Le anteprime del catalogo legacy e gli URL non canonici non vengono toccati.
    invalidateHoldPreview('set-rosso', 'Hold1');
    expect(versionedPreviewUrl('/api/holds/Hold1/preview')).toBe('/api/holds/Hold1/preview');
    expect(versionedPreviewUrl('/api/hold-sets/set-rosso/holds/Hold2/preview')).toBe('/api/hold-sets/set-rosso/holds/Hold2/preview');
  });

  it('cambia URL a ogni invalidazione, cosi un numero di presa riusato non mostra la miniatura precedente', () => {
    invalidateHoldPreview('set-rosso', 'Hold1');
    const first = versionedPreviewUrl(previewUrl);
    expect(first).toMatch(/^\/api\/hold-sets\/set-rosso\/holds\/Hold1\/preview\?v=[0-9a-z]+-\d+$/);
    invalidateHoldPreview('set-rosso', 'Hold1');
    expect(versionedPreviewUrl(previewUrl)).not.toBe(first);
  });

  it('caricamento ed eliminazione di una presa invalidano la sua anteprima', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
    await deleteHold('set-rosso', 'Hold1');
    const afterDelete = versionedPreviewUrl(previewUrl);
    expect(afterDelete).not.toBe(previewUrl);

    vi.stubGlobal('fetch', vi.fn(async () => Response.json(hold, { status: 201 })));
    await uploadHold('set-rosso', new Blob([new Uint8Array([1])]), 'tacca.glb', { type: 'tacca', anchoring: 'viti' });
    expect(versionedPreviewUrl(previewUrl)).not.toBe(afterDelete);
  });
});
