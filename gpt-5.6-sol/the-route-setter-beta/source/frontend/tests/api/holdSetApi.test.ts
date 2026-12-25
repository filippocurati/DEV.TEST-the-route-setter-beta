import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchHoldReadiness, holdDisplayName, holdSetEndpoints } from '../../src/api/holdApi';
import {
  buildHoldUploadForm, createHoldSet, deleteHold, deleteHoldSet, fetchHoldOptions, fetchHoldSet, fetchHoldSets, fetchSetHolds,
  isKnownOption, isNotFoundError, normalizeHoldSetInput, normalizeHoldUpdateInput, optionLabel, resetHoldOptionsCache,
  UNSPECIFIED_LABEL, updateHold, updateHoldSet, uploadHold,
} from '../../src/api/holdSetApi';

const set = {
  id: 'set-rosso', name: 'Rossi boulder', description: 'Maniglioni e pinze', color: '#C0392B', holdCount: 2,
  createdAt: '2026-12-01T10:00:00Z',
};
const hold = {
  id: 'Hold1', name: 'Tacca grande', previewUrl: '/api/hold-sets/set-rosso/holds/Hold1/preview',
  modelUrl: '/api/hold-sets/set-rosso/holds/Hold1/model', colliderUrl: null, colliderStatus: 'Pending',
  optionalAssetUrls: [], colliderFailureReason: null, type: 'tacca', anchoring: 'viti', color: '#C23A2E',
};
const options = {
  holdTypes: [
    { code: 'maniglione', label: 'Maniglione (jug)' }, { code: 'tacca', label: 'Tacca (crimp)' },
    { code: 'svaso', label: 'Svaso (sloper)' }, { code: 'volume', label: 'Volume' },
  ],
  anchorings: [
    { code: 'viti', label: 'Viti' }, { code: 'bullone', label: 'Bullone' }, { code: 'viti-e-bullone', label: 'Viti e bullone' },
  ],
};
const requestId = 'req-1';

/** Simula fetch registrando le chiamate e restituendo la risposta indicata. */
function mockFetch(response: () => Response) {
  const fetchMock = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => response());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => { resetHoldOptionsCache(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('API set di prese', () => {
  it('elenca e valida i set con nome e descrizione facoltativa', async () => {
    const fetchMock = mockFetch(() => Response.json([set, { ...set, id: 'set-vuoto', description: '' }]));
    await expect(fetchHoldSets()).resolves.toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledWith('/api/hold-sets', expect.objectContaining({ cache: 'no-store' }));
  });

  it.each([
    null, {}, [null], [{ ...set, id: 'Set Rosso' }], [{ ...set, id: '../x' }], [{ ...set, color: 'red' }],
    [{ ...set, color: '#12345' }], [{ ...set, name: '' }], [{ ...set, name: '   ' }], [{ ...set, name: undefined }],
    [{ ...set, name: 'x'.repeat(81) }], [{ ...set, description: 'x'.repeat(501) }], [{ ...set, description: null }],
    [{ ...set, holdCount: -1 }], [{ ...set, holdCount: 1.5 }], [{ ...set, createdAt: 'ieri' }], [set, set],
  ])('rifiuta elenchi malformati: %j', async (body) => {
    mockFetch(() => Response.json(body));
    await expect(fetchHoldSets()).rejects.toMatchObject({ name: 'AppError', category: 'Parsing' });
  });

  it('crea un set con JSON normalizzato', async () => {
    const fetchMock = mockFetch(() => Response.json(set, { status: 201 }));
    await expect(createHoldSet({ name: '  Rossi boulder ', description: ' Maniglioni e pinze ', color: '#c0392b' }))
      .resolves.toEqual(set);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/hold-sets');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init?.body))).toEqual({ name: 'Rossi boulder', description: 'Maniglioni e pinze', color: '#C0392B' });
  });

  it('valida nome, descrizione e colore prima di chiamare il backend', async () => {
    const fetchMock = mockFetch(() => Response.json(set));
    await expect(createHoldSet({ name: '   ', description: 'ok', color: '#000000' })).rejects.toMatchObject({ category: 'UI' });
    await expect(updateHoldSet('set-rosso', { name: 'ok', description: '', color: 'blu' })).rejects.toMatchObject({ category: 'UI' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(normalizeHoldSetInput({ name: 'x'.repeat(81), description: '', color: '#000000' })).toMatchObject({ field: 'name' });
    expect(normalizeHoldSetInput({ name: 'ok', description: 'x'.repeat(501), color: '#000000' })).toMatchObject({ field: 'description' });
    expect(normalizeHoldSetInput({ name: 'ok', description: '', color: '#00000' })).toMatchObject({ field: 'color' });
    expect(normalizeHoldSetInput({ name: 'x'.repeat(80), description: ` ${'d'.repeat(500)} `, color: '#abcdef' })).toEqual({
      value: { name: 'x'.repeat(80), description: 'd'.repeat(500), color: '#ABCDEF' },
    });
    expect(normalizeHoldSetInput({ name: 'Senza descrizione', description: '   ', color: '#abcdef' })).toEqual({
      value: { name: 'Senza descrizione', description: '', color: '#ABCDEF' },
    });
  });

  it('traduce il 400 del backend in un messaggio sicuro mantenendo la correlazione', async () => {
    mockFetch(() => Response.json({ message: 'RAW_SECRET', requestId }, { status: 400 }));
    await expect(createHoldSet({ name: 'Blu', description: '', color: '#0000FF' })).rejects.toMatchObject({
      publicMessage: 'Dati del set non validi: controlla nome, descrizione e colore.', requestId, category: 'Http',
    });
  });

  it('aggiorna con PUT (solo dati del set) ed elimina con DELETE accettando 204', async () => {
    const fetchMock = mockFetch(() => Response.json({ ...set, color: '#00FF00' }));
    await expect(updateHoldSet('set-rosso', { name: 'Rossi boulder', description: '', color: '#00ff00' }))
      .resolves.toMatchObject({ color: '#00FF00' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hold-sets/set-rosso');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ name: 'Rossi boulder', description: '', color: '#00FF00' });

    const deleteMock = mockFetch(() => new Response(null, { status: 204 }));
    await expect(deleteHoldSet('set-rosso')).resolves.toBeUndefined();
    await expect(deleteHold('set-rosso', 'Hold3')).resolves.toBeUndefined();
    expect(deleteMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ['/api/hold-sets/set-rosso', 'DELETE'], ['/api/hold-sets/set-rosso/holds/Hold3', 'DELETE'],
    ]);
  });

  it('spiega perche un set o una presa usati da una via non si eliminano', async () => {
    const message = 'Il set e usato dalla via "Diedro": non puo essere eliminato.';
    mockFetch(() => Response.json({ message, requestId }, { status: 409 }));
    await expect(deleteHoldSet('set-rosso')).rejects.toMatchObject({ publicMessage: message });
    await expect(deleteHold('set-rosso', 'Hold1')).rejects.toMatchObject({ publicMessage: message });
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

  it('legge le prese del set con nome, tipologia, ancoraggio e colore rilevato', async () => {
    const fetchMock = mockFetch(() => Response.json([hold, { ...hold, id: 'Hold2', type: null, anchoring: null, color: null }]));
    const holds = await fetchSetHolds('set-rosso');
    expect(holds[0]).toEqual(hold);
    expect(holds[1]).toMatchObject({ type: null, anchoring: null, color: null });
    expect(holdDisplayName(holds[0])).toBe('Tacca grande');
    expect(holdDisplayName({ id: 'Hold2', name: '  ' })).toBe('Hold2');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hold-sets/set-rosso/holds');
  });

  it('accetta codici sconosciuti e manifest senza i nuovi campi', async () => {
    const { type: _type, anchoring: _anchoring, color: _color, ...legacy } = hold;
    mockFetch(() => Response.json([{ ...hold, type: 'presa-futura', anchoring: 'magnete' }, { ...legacy, id: 'Hold2' }]));
    await expect(fetchSetHolds('set-rosso')).resolves.toHaveLength(2);
  });

  it.each([
    { name: { html: '<b>' } }, { type: 42 }, { anchoring: ['viti'] }, { color: 'rosso' }, { color: '#12345' },
  ])('rifiuta campi del manifest non conformi: %j', async (patch) => {
    mockFetch(() => Response.json([{ ...hold, ...patch }]));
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

describe('opzioni anagrafiche delle prese', () => {
  it('carica tipologie e ancoraggi una sola volta per sessione', async () => {
    const fetchMock = mockFetch(() => Response.json(options));
    await expect(fetchHoldOptions()).resolves.toEqual(options);
    await expect(fetchHoldOptions()).resolves.toEqual(options);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hold-options');
  });

  it('non conserva in cache un errore e rifiuta elenchi malformati', async () => {
    mockFetch(() => Response.json({ holdTypes: [], anchorings: options.anchorings }));
    await expect(fetchHoldOptions()).rejects.toMatchObject({ category: 'Parsing' });
    mockFetch(() => Response.json({ ...options, anchorings: [...options.anchorings, { code: 'viti', label: 'Doppia' }] }));
    await expect(fetchHoldOptions()).rejects.toMatchObject({ category: 'Parsing' });
    const fetchMock = mockFetch(() => Response.json(options));
    await expect(fetchHoldOptions()).resolves.toEqual(options);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('mostra "Non specificato" per codici assenti o sconosciuti', () => {
    expect(optionLabel(options.holdTypes, 'svaso')).toBe('Svaso (sloper)');
    expect(optionLabel(options.holdTypes, 'sconosciuto')).toBe(UNSPECIFIED_LABEL);
    expect(optionLabel(options.holdTypes, null)).toBe('Non specificato');
    expect(optionLabel(null, 'svaso')).toBe('Non specificato');
    expect(isKnownOption(options.anchorings, 'viti-e-bullone')).toBe(true);
    expect(isKnownOption(options.anchorings, 'magnete')).toBe(false);
    expect(isKnownOption(options.anchorings, undefined)).toBe(false);
  });

  it('valida nome, tipologia e ancoraggio di una presa', () => {
    expect(normalizeHoldUpdateInput({ name: ' Tacca ', type: 'tacca', anchoring: 'viti' }))
      .toEqual({ value: { name: 'Tacca', type: 'tacca', anchoring: 'viti' } });
    expect(normalizeHoldUpdateInput({ name: ' ', type: 'tacca', anchoring: 'viti' })).toMatchObject({ field: 'name' });
    expect(normalizeHoldUpdateInput({ name: 'x'.repeat(81), type: 'tacca', anchoring: 'viti' })).toMatchObject({ field: 'name' });
    expect(normalizeHoldUpdateInput({ name: 'Tacca', type: '', anchoring: 'viti' })).toMatchObject({ field: 'type' });
    expect(normalizeHoldUpdateInput({ name: 'Tacca', type: 'tacca', anchoring: '' })).toMatchObject({ field: 'anchoring' });
  });
});

describe('upload multipart e modifica delle prese', () => {
  const glb = new Blob([new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0])], { type: 'model/gltf-binary' });
  const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
  const metadata = { name: 'Tacca grande', type: 'tacca', anchoring: 'viti-e-bullone', color: '#c23a2e' };

  it('costruisce il form con model, preview facoltativa e dati anagrafici', () => {
    const form = buildHoldUploadForm(glb, 'Tacca grande.glb', metadata, png);
    expect((form.get('model') as File).name).toBe('Tacca grande.glb');
    expect((form.get('preview') as File).name).toBe('Tacca grande.png');
    expect(form.get('name')).toBe('Tacca grande');
    expect(form.get('type')).toBe('tacca');
    expect(form.get('anchoring')).toBe('viti-e-bullone');
    expect(form.get('color')).toBe('#C23A2E');
    const minimal = buildHoldUploadForm(glb, 'x.glb', { type: 'svaso', anchoring: 'viti', color: null }, null);
    expect(minimal.has('preview')).toBe(false);
    expect(minimal.has('name')).toBe(false);
    expect(minimal.has('color')).toBe(false);
  });

  it('invia una presa per richiesta e valida il manifest restituito', async () => {
    const fetchMock = mockFetch(() => Response.json(hold, { status: 201 }));
    await expect(uploadHold('set-rosso', glb, 'Tacca grande.glb', metadata, png)).resolves.toEqual(hold);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/hold-sets/set-rosso/holds');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeInstanceOf(FormData);
    // Il boundary multipart viene impostato dal browser: nessun Content-Type esplicito.
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false);
    const body = init?.body as FormData;
    expect(body.has('preview')).toBe(true);
    expect([body.get('name'), body.get('type'), body.get('anchoring'), body.get('color')])
      .toEqual(['Tacca grande', 'tacca', 'viti-e-bullone', '#C23A2E']);
  });

  it('esige tipologia e ancoraggio e usa il nome del file se il nome manca', async () => {
    const fetchMock = mockFetch(() => Response.json(hold, { status: 201 }));
    await expect(uploadHold('set-rosso', glb, 'a.glb', { type: '', anchoring: 'viti' })).rejects.toMatchObject({ category: 'UI' });
    await expect(uploadHold('set-rosso', glb, 'a.glb', { type: 'tacca', anchoring: '' })).rejects.toMatchObject({ category: 'UI' });
    expect(fetchMock).not.toHaveBeenCalled();
    await uploadHold('set-rosso', glb, 'Pinza blu.glb', { name: '  ', type: 'pinza', anchoring: 'bullone' });
    expect((fetchMock.mock.calls[0][1]?.body as FormData).get('name')).toBe('Pinza blu');
  });

  it('carica senza preview quando l anteprima supera 5 MB', async () => {
    const fetchMock = mockFetch(() => Response.json(hold, { status: 201 }));
    const huge = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' });
    await uploadHold('set-rosso', glb, 'a.glb', metadata, huge);
    expect((fetchMock.mock.calls[0][1]?.body as FormData).has('preview')).toBe(false);
  });

  it('rifiuta modelli vuoti e risposte non conformi, traduce 413', async () => {
    const fetchMock = mockFetch(() => Response.json({ ...hold, id: 'presa' }, { status: 201 }));
    await expect(uploadHold('set-rosso', new Blob([]), 'vuoto.glb', metadata)).rejects.toMatchObject({ category: 'UI' });
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(uploadHold('set-rosso', glb, 'a.glb', metadata)).rejects.toMatchObject({ category: 'Parsing' });
    mockFetch(() => new Response('<html>RAW</html>', { status: 413 }));
    await expect(uploadHold('set-rosso', glb, 'a.glb', metadata)).rejects.toMatchObject({
      publicMessage: 'Modello troppo grande: il limite e 50 MB.',
    });
  });

  it('modifica nome, tipologia e ancoraggio con PUT JSON', async () => {
    const updated = { ...hold, name: 'Tacca piccola', type: 'lista', anchoring: 'bullone' };
    const fetchMock = mockFetch(() => Response.json(updated));
    await expect(updateHold('set-rosso', 'Hold1', { name: ' Tacca piccola ', type: 'lista', anchoring: 'bullone' }))
      .resolves.toEqual(updated);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/hold-sets/set-rosso/holds/Hold1');
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(String(init?.body))).toEqual({ name: 'Tacca piccola', type: 'lista', anchoring: 'bullone' });
  });

  it('rifiuta modifiche non valide, risposte di un altra presa e traduce 404', async () => {
    const fetchMock = mockFetch(() => Response.json({ ...hold, id: 'Hold9' }));
    await expect(updateHold('set-rosso', 'Hold1', { name: 'x', type: '', anchoring: 'viti' })).rejects.toMatchObject({ category: 'UI' });
    await expect(updateHold('set-rosso', '../Hold1', { name: 'x', type: 'tacca', anchoring: 'viti' })).rejects.toMatchObject({ category: 'UI' });
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(updateHold('set-rosso', 'Hold1', { name: 'x', type: 'tacca', anchoring: 'viti' })).rejects.toMatchObject({ category: 'Parsing' });
    mockFetch(() => Response.json({ message: 'x', requestId }, { status: 404 }));
    await expect(updateHold('set-rosso', 'Hold1', { name: 'x', type: 'tacca', anchoring: 'viti' })).rejects.toMatchObject({
      publicMessage: 'La presa non esiste piu.',
    });
  });
});
