import { afterEach, describe, expect, it, vi } from 'vitest';
import { Group, type LoadingManager } from 'three';
import type { HoldManifest } from '../../src/api/holdApi';
import { AppError } from '../../src/errors/AppError';
import { assertModelMatchesCollider, assertPlausibleHoldCollider, assertSupportedGlb, loadHoldModel } from '../../src/holds/holdResources';

const { parse } = vi.hoisted(() => ({ parse: vi.fn() }));
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    constructor(private readonly manager: LoadingManager) {}
    parseAsync(bytes: ArrayBuffer, path: string) { return parse(this.manager, bytes, path); }
  },
}));
const definition: HoldManifest = { id: 'HoldTest', previewUrl: null, modelUrl: '/api/holds/HoldTest/model',
  colliderUrl: null, colliderStatus: 'Ready', optionalAssetUrls: [] };

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('caricamento modello sicuro CON02', () => {
  it('conserva gli errori HTTP e permette di ritentare dopo un parsing fallito', async () => {
    vi.stubGlobal('window', { location: { href: 'http://localhost/' } });
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(new Uint8Array([1, 2, 3]))));
    vi.stubGlobal('fetch', fetchMock);
    parse.mockRejectedValueOnce(new SyntaxError('RAW_GLB https://private/?token=secret'));
    await expect(loadHoldModel(definition)).rejects.toMatchObject({
      name: 'AppError', publicMessage: 'Impossibile leggere il modello della presa.', category: 'AssetLoad',
    });
    const template = new Group();
    parse.mockResolvedValueOnce({ scene: template });
    const resource = await loadHoldModel(definition);
    expect(resource.template).toBe(template);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(parse.mock.calls[0][2]).toBe('/api/holds/HoldTest/assets/');
    resource.dispose();
  });

  it('rifiuta risorse secondarie fallite anche quando il loader risolve', async () => {
    vi.stubGlobal('window', { location: { href: 'http://localhost/' } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3]))));
    parse.mockImplementationOnce(async (manager: LoadingManager) => {
      manager.onError('https://private/texture?token=secret');
      return { scene: new Group() };
    });
    await expect(loadHoldModel(definition)).rejects.toMatchObject({
      publicMessage: 'Impossibile caricare le risorse del modello della presa.', category: 'AssetLoad',
    });
  });

  it('non perde la correlazione della richiesta del GLB', async () => {
    const errorId = '12345678123412341234123456789abc';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      message: 'RAW', errorId, requestId: 'model-request',
    }), { status: 500 })));
    await expect(loadHoldModel(definition)).rejects.toBeInstanceOf(AppError);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      message: 'RAW', errorId, requestId: 'model-request',
    }), { status: 500 })));
    await expect(loadHoldModel(definition)).rejects.toMatchObject({ errorId, requestId: 'model-request' });
    expect(parse).not.toHaveBeenCalled();
  });

  it('rifiuta con messaggio esplicito un GLB compresso senza invocare il loader', async () => {
    vi.stubGlobal('window', { location: { href: 'http://localhost/' } });
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(
      new Response(glb({ asset: { version: '2.0' }, extensionsUsed: ['KHR_draco_mesh_compression'] })),
    )));
    await expect(loadHoldModel(definition)).rejects.toMatchObject({
      name: 'AppError', category: 'AssetLoad',
      publicMessage: 'GLB compresso (Draco o meshopt) non supportato: esporta il modello senza compressione.',
    });
    expect(parse).not.toHaveBeenCalled();
  });
});

/** Compone un GLB minimo con il solo chunk JSON indicato. */
function glb(json: unknown): ArrayBuffer {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const padded = Math.ceil(text.length / 4) * 4;
  const bytes = new Uint8Array(20 + padded).fill(0x20);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.length, true);
  view.setUint32(12, padded, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.set(text, 20);
  return bytes.buffer;
}

describe('controlli sugli asset eterogenei', () => {
  it.each([
    [{ extensionsUsed: ['KHR_draco_mesh_compression'] }, true],
    [{ extensionsRequired: ['EXT_meshopt_compression'], extensionsUsed: ['EXT_meshopt_compression'] }, true],
    // meshopt facoltativo ha un buffer di ripiego leggibile senza decoder.
    [{ extensionsUsed: ['EXT_meshopt_compression'] }, false],
    [{ extensionsUsed: ['KHR_materials_unlit'] }, false],
    [{}, false],
  ])('riconosce la compressione dichiarata in %o', (json, compressed) => {
    const check = (): void => assertSupportedGlb(glb({ asset: { version: '2.0' }, ...json }));
    if (compressed) expect(check).toThrow(/Draco o meshopt/);
    else expect(check).not.toThrow();
  });

  it('lascia al loader i contenuti che non sono GLB interpretabili', () => {
    expect(() => assertSupportedGlb(new Uint8Array([1, 2, 3]).buffer)).not.toThrow();
    const broken = new Uint8Array(glb({}));
    broken[20] = 0x5b;
    expect(() => assertSupportedGlb(broken.buffer)).not.toThrow();
  });

  /** Parallelepipedo con base alla quota indicata. */
  const box = (half: number, depth: number, baseZ = 0): number[] => [-half, half].flatMap(
    (x) => [-half, half].flatMap((y) => [baseZ, baseZ + depth].flatMap((z) => [x, y, z])),
  );

  it.each([
    ['piede da 2 cm', box(0.01, 0.008)],
    ['macro da 55 cm', box(0.19, 0.2)],
    ['presa storica da 1 m', box(0.35, 0.3)],
    ['base entro 2 mm dal piano', box(0.05, 0.04, 0.0015)],
    ['base appena sotto il piano', box(0.05, 0.04, -0.002)],
  ])('accetta %s', (_name, vertices) => {
    expect(() => assertPlausibleHoldCollider(vertices)).not.toThrow();
  });

  it.each([
    ['pivot al centro del volume', box(0.05, 0.04, -0.02), /pivot della presa non e sul retro: la base dista 20\.0 mm/],
    ['pivot staccato dal retro', box(0.05, 0.04, 0.0125), /la base dista 12\.5 mm dal piano di appoggio \(massimo 2 mm\)/],
    ['modello in millimetri', box(50, 40), /Dimensione della presa non plausibile: 147.0 m /],
    ['modello microscopico', box(0.001, 0.001), /Dimensione della presa non plausibile: 3\.0 mm /],
  ])('rifiuta %s con un messaggio specifico e non oscurato', (_name, vertices, message) => {
    let thrown: unknown;
    try { assertPlausibleHoldCollider(vertices); } catch (error) { thrown = error; }
    expect(thrown).toBeInstanceOf(AppError);
    expect((thrown as AppError).publicMessage).toMatch(message);
    expect((thrown as AppError).category).toBe('AssetLoad');
  });
});

describe('cache dei modelli per URL', () => {
  it('condivide template e materiali originali tra caricamenti dello stesso modello', async () => {
    vi.stubGlobal('window', { location: { href: 'http://localhost/' } });
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal('fetch', fetchMock);
    const template = new Group();
    parse.mockResolvedValueOnce({ scene: template });
    const first = await loadHoldModel({ ...definition, id: 'HoldCache', modelUrl: '/api/holds/HoldCache/model' });
    const second = await loadHoldModel({ ...definition, id: 'HoldCache', modelUrl: '/api/holds/HoldCache/model' });
    expect(second.template).toBe(first.template);
    expect(first.template).toBe(template);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    first.dispose();
    second.dispose();
  });
});

describe('coerenza fra GLB ricevuto e collider', () => {
  /** SHA-256 dei byte [1, 2, 3], nel formato `sourceHash` del backend. */
  const BYTES_HASH = 'sha256:039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81';
  const OTHER_HASH = `sha256:${'b'.repeat(64)}`;

  /** Fetch simulato che serve sempre gli stessi tre byte e conta le richieste del modello. */
  function serveBytes() {
    vi.stubGlobal('window', { location: { href: 'http://localhost/' } });
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(new Uint8Array([1, 2, 3]))));
    vi.stubGlobal('fetch', fetchMock);
    parse.mockImplementation(async () => ({ scene: new Group() }));
    return fetchMock;
  }

  it('calcola l impronta una sola volta per download e la condivide fra le istanze', async () => {
    const fetchMock = serveBytes();
    const digest = vi.spyOn(globalThis.crypto.subtle, 'digest');
    const [first, second] = await Promise.all([loadHoldModel(definition), loadHoldModel(definition)]);
    expect(first.sourceFingerprint).toBe(BYTES_HASH);
    expect(second.sourceFingerprint).toBe(BYTES_HASH);
    expect(digest).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(definition.modelUrl, expect.objectContaining({ cache: 'no-cache' }));
    expect(assertModelMatchesCollider(first, BYTES_HASH)).toBe('match');
    first.dispose();
    second.dispose();
    digest.mockRestore();
  });

  it('rifiuta un GLB diverso dal collider, lo esclude dalla cache e lo riscarica al tentativo successivo', async () => {
    const fetchMock = serveBytes();
    const stale = await loadHoldModel(definition);
    const holder = await loadHoldModel(definition);
    let thrown: unknown;
    try { assertModelMatchesCollider(stale, OTHER_HASH); } catch (error) { thrown = error; }
    expect(thrown).toBeInstanceOf(AppError);
    expect((thrown as AppError).publicMessage).toBe('Il modello grafico della presa HoldTest non corrisponde alla sua geometria fisica '
      + '(collider): la presa non viene usata. Ricarica la pagina; se il problema persiste riavvia il server.');
    expect((thrown as AppError).category).toBe('AssetLoad');
    expect((thrown as AppError).context).toMatchObject({ resource: 'HoldTest', event: 'model-collider-mismatch' });
    stale.dispose();
    // Il modello rifiutato non e piu servito dalla cache: un nuovo caricamento lo riscarica.
    const fresh = await loadHoldModel(definition);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fresh.template).not.toBe(holder.template);
    // Il rilascio di chi usava ancora il vecchio modello non tocca la nuova voce di cache.
    holder.dispose();
    const reused = await loadHoldModel(definition);
    expect(reused.template).toBe(fresh.template);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fresh.dispose();
    reused.dispose();
  });

  it('senza crypto.subtle carica il modello con impronta assente e verifica non disponibile', async () => {
    serveBytes();
    vi.stubGlobal('crypto', {});
    const resource = await loadHoldModel(definition);
    expect(resource.sourceFingerprint).toBeNull();
    expect(assertModelMatchesCollider(resource, OTHER_HASH)).toBe('unverifiable');
    resource.dispose();
  });
});
