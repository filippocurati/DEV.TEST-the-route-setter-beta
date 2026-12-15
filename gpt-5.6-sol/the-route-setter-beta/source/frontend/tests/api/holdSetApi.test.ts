import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchHoldReadiness, holdDisplayName, holdSetEndpoints } from '../../src/api/holdApi';
import {
  buildHoldUploadForm, createHoldSet, deleteHold, deleteHoldSet, fetchHoldSet, fetchHoldSets, fetchSetHolds,
  isNotFoundError, normalizeHoldSetInput, replaceHoldPreview, updateHoldSet, uploadHold,
} from '../../src/api/holdSetApi';

const set = { id: 'set-rosso', description: 'Rosso boulder', color: '#C0392B', holdCount: 2, createdAt: '2026-12-01T10:00:00Z' };
const hold = {
  id: 'Hold1', name: 'Tacca grande', previewUrl: '/api/hold-sets/set-rosso/holds/Hold1/preview',
  modelUrl: '/api/hold-sets/set-rosso/holds/Hold1/model', colliderUrl: null, colliderStatus: 'Pending',
  optionalAssetUrls: [], colliderFailureReason: null,
};
const requestId = 'req-1';

/** Simula fetch registrando le chiamate e restituendo la risposta indicata. */
function mockFetch(response: () => Response) {
  const fetchMock = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => response());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('API set di prese', () => {
  it('elenca e valida i set', async () => {
    const fetchMock = mockFetch(() => Response.json([set]));
    await expect(fetchHoldSets()).resolves.toEqual([set]);
    expect(fetchMock).toHaveBeenCalledWith('/api/hold-sets', expect.objectContaining({ cache: 'no-store' }));
  });

  it.each([
    null, {}, [null], [{ ...set, id: 'Set Rosso' }], [{ ...set, id: '../x' }], [{ ...set, color: 'red' }],
    [{ ...set, color: '#12345' }], [{ ...set, description: '' }], [{ ...set, description: 'x'.repeat(201) }],
    [{ ...set, holdCount: -1 }], [{ ...set, holdCount: 1.5 }], [{ ...set, createdAt: 'ieri' }], [set, set],
  ])('rifiuta elenchi malformati: %j', async (body) => {
    mockFetch(() => Response.json(body));
    await expect(fetchHoldSets()).rejects.toMatchObject({ name: 'AppError', category: 'Parsing' });
  });

  it('crea un set con JSON normalizzato', async () => {
    const fetchMock = mockFetch(() => Response.json(set, { status: 201 }));
    await expect(createHoldSet({ description: '  Rosso boulder ', color: '#c0392b' })).resolves.toEqual(set);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/hold-sets');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init?.body))).toEqual({ description: 'Rosso boulder', color: '#C0392B' });
  });

  it('valida descrizione e colore prima di chiamare il backend', async () => {
    const fetchMock = mockFetch(() => Response.json(set));
    await expect(createHoldSet({ description: '   ', color: '#000000' })).rejects.toMatchObject({ category: 'UI' });
    await expect(updateHoldSet('set-rosso', { description: 'ok', color: 'blu' })).rejects.toMatchObject({ category: 'UI' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(normalizeHoldSetInput({ description: 'x'.repeat(201), color: '#000000' })).toHaveProperty('error');
    expect(normalizeHoldSetInput({ description: 'x'.repeat(200), color: '#abcdef' })).toEqual({
      value: { description: 'x'.repeat(200), color: '#ABCDEF' },
    });
  });

  it('traduce il 400 del backend in un messaggio sicuro mantenendo la correlazione', async () => {
    mockFetch(() => Response.json({ message: 'RAW_SECRET', requestId }, { status: 400 }));
    await expect(createHoldSet({ description: 'Blu', color: '#0000FF' })).rejects.toMatchObject({
      publicMessage: 'Dati del set non validi: controlla descrizione e colore.', requestId, category: 'Http',
    });
  });

  it('aggiorna con PUT ed elimina con DELETE accettando 204', async () => {
    const fetchMock = mockFetch(() => Response.json({ ...set, color: '#00FF00' }));
    await expect(updateHoldSet('set-rosso', { description: 'Rosso boulder', color: '#00ff00' }))
      .resolves.toMatchObject({ color: '#00FF00' });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hold-sets/set-rosso');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT');

    const deleteMock = mockFetch(() => new Response(null, { status: 204 }));
    await expect(deleteHoldSet('set-rosso')).resolves.toBeUndefined();
    await expect(deleteHold('set-rosso', 'Hold3')).resolves.toBeUndefined();
    expect(deleteMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ['/api/hold-sets/set-rosso', 'DELETE'], ['/api/hold-sets/set-rosso/holds/Hold3', 'DELETE'],
    ]);
  });

  it('riconosce un set inesistente e rifiuta identificativi non validi senza richieste', async () => {
    const fetchMock = mockFetch(() => Response.json({ message: 'x', requestId }, { status: 404 }));
    const error = await fetchHoldSet('set-perso').catch((failure: unknown) => failure);
    expect(isNotFoundError(error)).toBe(true);
    expect(error).toMatchObject({ publicMessage: 'Il set di prese richiesto non esiste piu.' });
    await expect(fetchHoldSet('../../api/holds')).rejects.toMatchObject({ category: 'UI' });
    await expect(deleteHold('set-rosso', '../Hold1')).rejects.toMatchObject({ category: 'UI' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('legge le prese del set con il nome del file', async () => {
    const fetchMock = mockFetch(() => Response.json([hold]));
    const holds = await fetchSetHolds('set-rosso');
    expect(holds).toEqual([hold]);
    expect(holdDisplayName(holds[0])).toBe('Tacca grande');
    expect(holdDisplayName({ id: 'Hold2', name: '  ' })).toBe('Hold2');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hold-sets/set-rosso/holds');
  });

  it('rifiuta un nome non testuale nel manifest', async () => {
    mockFetch(() => Response.json([{ ...hold, name: { html: '<b>' } }]));
    await expect(fetchSetHolds('set-rosso')).rejects.toMatchObject({ category: 'Parsing' });
  });

  it('esige l URL canonico del collider del set nella readiness', async () => {
    const endpoints = holdSetEndpoints('set-rosso');
    const ready = { id: 'Hold1', colliderStatus: 'Ready', colliderUrl: '/api/hold-sets/set-rosso/holds/Hold1/collider' };
    const fetchMock = mockFetch(() => Response.json([ready]));
    await expect(fetchHoldReadiness(endpoints)).resolves.toEqual([ready]);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hold-sets/set-rosso/holds/status');
    for (const colliderUrl of ['/api/holds/Hold1/collider', '/api/hold-sets/altro/holds/Hold1/collider']) {
      mockFetch(() => Response.json([{ ...ready, colliderUrl }]));
      await expect(fetchHoldReadiness(endpoints)).rejects.toMatchObject({ category: 'Parsing' });
    }
    expect(() => holdSetEndpoints('Set Rosso')).toThrow();
  });
});

describe('upload multipart delle prese', () => {
  const glb = new Blob([new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0])], { type: 'model/gltf-binary' });
  const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });

  it('costruisce il form con model e preview opzionale', () => {
    const withPreview = buildHoldUploadForm(glb, 'Tacca grande.glb', png);
    expect((withPreview.get('model') as File).name).toBe('Tacca grande.glb');
    expect((withPreview.get('preview') as File).name).toBe('Tacca grande.png');
    expect(buildHoldUploadForm(glb, 'x.glb', null).has('preview')).toBe(false);
  });

  it('invia una presa per richiesta e valida il manifest restituito', async () => {
    const fetchMock = mockFetch(() => Response.json(hold, { status: 201 }));
    await expect(uploadHold('set-rosso', glb, 'Tacca grande.glb', png)).resolves.toEqual(hold);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/hold-sets/set-rosso/holds');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeInstanceOf(FormData);
    // Il boundary multipart viene impostato dal browser: nessun Content-Type esplicito.
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false);
    expect((init?.body as FormData).has('preview')).toBe(true);
  });

  it('carica senza preview quando l anteprima manca o supera 5 MB', async () => {
    const fetchMock = mockFetch(() => Response.json(hold, { status: 201 }));
    const huge = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' });
    await uploadHold('set-rosso', glb, 'a.glb', huge);
    expect((fetchMock.mock.calls[0][1]?.body as FormData).has('preview')).toBe(false);
  });

  it('rifiuta modelli vuoti e risposte non conformi, traduce 413', async () => {
    const fetchMock = mockFetch(() => Response.json({ ...hold, id: 'presa' }, { status: 201 }));
    await expect(uploadHold('set-rosso', new Blob([]), 'vuoto.glb')).rejects.toMatchObject({ category: 'UI' });
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(uploadHold('set-rosso', glb, 'a.glb')).rejects.toMatchObject({ category: 'Parsing' });
    mockFetch(() => new Response('<html>RAW</html>', { status: 413 }));
    await expect(uploadHold('set-rosso', glb, 'a.glb')).rejects.toMatchObject({
      publicMessage: 'Modello troppo grande: il limite e 50 MB.',
    });
  });

  it('sostituisce l anteprima con PUT multipart', async () => {
    const fetchMock = mockFetch(() => new Response(null, { status: 204 }));
    await expect(replaceHoldPreview('set-rosso', 'Hold1', png)).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/hold-sets/set-rosso/holds/Hold1/preview');
    expect(init?.method).toBe('PUT');
    expect((init?.body as FormData).get('preview')).toBeInstanceOf(Blob);
  });
});
