import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '../../src/app/appShell';
import {
  formatRoute, parseRoute, requiresPageReload, sameRoute, setFlashNotice, takeFlashNotice, type AppRoute,
} from '../../src/app/router';
import type { AppView, ViewContext } from '../../src/app/view';

const zoneId = 'a'.repeat(32);
const routeId = '0123456789abcdef0123456789abcdef';

afterEach(() => { vi.unstubAllGlobals(); });

describe('router ad hash dell\'anagrafica', () => {
  it.each<[string, AppRoute]>([
    ['', { view: 'home' }],
    ['#', { view: 'home' }],
    ['#/', { view: 'home' }],
    ['#/zone', { view: 'zones' }],
    ['#/zone/', { view: 'zones' }],
    [`#/zone/${zoneId}`, { view: 'zone', zoneId }],
    ['#/nuova-via', { view: 'new-route', zoneId: null }],
    [`#/nuova-via/${zoneId}`, { view: 'new-route', zoneId }],
    [`#/vie/${routeId}`, { view: 'route', routeId }],
    [`#/vie/${routeId}/revisioni/1`, { view: 'editor', routeId, revision: 1 }],
    [`#/vie/${routeId}/revisioni/12`, { view: 'editor', routeId, revision: 12 }],
  ])('interpreta %s', (hash, expected) => {
    expect(parseRoute(hash)).toEqual(expected);
  });

  it.each([
    '#/sconosciuta',
    '#/zone/ABC',
    `#/zone/${zoneId.toUpperCase()}`,
    `#/zone/${zoneId}x`,
    '#/zone/../../etc',
    `#/vie/${routeId}/revisioni/0`,
    `#/vie/${routeId}/revisioni/-1`,
    `#/vie/${routeId}/revisioni/1.5`,
    `#/vie/${routeId}/revisioni/01`,
    `#/vie/${routeId}/revisioni/1234567890`,
    '#/vie/<script>',
  ])('rifiuta indirizzi o identificativi non conformi: %s', (hash) => {
    expect(parseRoute(hash)).toEqual({ view: 'not-found' });
  });

  it.each<AppRoute>([
    { view: 'home' },
    { view: 'zones' },
    { view: 'zone', zoneId },
    { view: 'new-route', zoneId: null },
    { view: 'new-route', zoneId },
    { view: 'route', routeId },
    { view: 'editor', routeId, revision: 3 },
  ])('formatRoute e parseRoute sono inversi: %j', (route) => {
    expect(parseRoute(formatRoute(route))).toEqual(route);
  });

  it('confronta le destinazioni', () => {
    expect(sameRoute({ view: 'route', routeId }, { view: 'route', routeId })).toBe(true);
    expect(sameRoute({ view: 'editor', routeId, revision: 1 }, { view: 'editor', routeId, revision: 2 })).toBe(false);
    expect(sameRoute({ view: 'home' }, { view: 'not-found' })).toBe(false);
  });
});

describe('rotte dei set di prese e della tracciatura', () => {
  it.each<[string, AppRoute]>([
    ['#/anagrafica', { view: 'registry' }],
    ['#/anagrafica/', { view: 'registry' }],
    ['#/anagrafica/set-rosso', { view: 'set-detail', setId: 'set-rosso' }],
    ['#/tracciatura', { view: 'tracing-picker' }],
    ['#/tracciatura/set-1', { view: 'workspace', setId: 'set-1' }],
  ])('riconosce %s', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });

  it.each([
    '#/anagrafica/Set Rosso', '#/anagrafica/-set', '#/tracciatura/set/altro',
    '#/tracciatura/%2e%2e', `#/anagrafica/${'a'.repeat(64)}`, '#/ANAGRAFICA',
  ])('non riconosce un hash non valido: %s', (hash) => {
    expect(parseRoute(hash)).toEqual({ view: 'not-found' });
  });

  it('costruisce hash canonici reversibili', () => {
    const routes: AppRoute[] = [
      { view: 'registry' }, { view: 'set-detail', setId: 'a1' },
      { view: 'tracing-picker' }, { view: 'workspace', setId: 'b-2' },
    ];
    for (const route of routes) expect(parseRoute(formatRoute(route))).toEqual(route);
  });

  it('richiede il ricaricamento solo entrando, uscendo o cambiando set di tracciatura', () => {
    const workspaceA: AppRoute = { view: 'workspace', setId: 'a' };
    expect(requiresPageReload({ view: 'home' }, { view: 'registry' })).toBe(false);
    expect(requiresPageReload({ view: 'zones' }, { view: 'editor', routeId, revision: 1 })).toBe(false);
    expect(requiresPageReload({ view: 'tracing-picker' }, workspaceA)).toBe(true);
    expect(requiresPageReload(workspaceA, { view: 'tracing-picker' })).toBe(true);
    expect(requiresPageReload(workspaceA, { view: 'workspace', setId: 'b' })).toBe(true);
    expect(requiresPageReload(workspaceA, { view: 'workspace', setId: 'a' })).toBe(false);
  });
});

describe('avvisi tra viste', () => {
  it('conserva un solo avviso valido in sessionStorage', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    });
    setFlashNotice('Set eliminato.', 'success');
    expect(takeFlashNotice()).toEqual({ message: 'Set eliminato.', tone: 'success' });
    expect(takeFlashNotice()).toBeNull();
    store.set('route-setter:notice', '{"message":1}');
    expect(takeFlashNotice()).toBeNull();
  });
});

describe('shell applicativa', () => {
  /** Finestra e documento finti con hash, cronologia e listener hashchange. */
  function fakeEnvironment(initialHash: string) {
    const listeners = new Map<string, Set<(event: unknown) => void>>();
    const location = {
      hash: initialHash,
      reload: vi.fn(),
      replace: vi.fn(),
    };
    const history = { state: null, replaceState: vi.fn((_s: unknown, _t: string, hash: string) => { location.hash = hash; }) };
    vi.stubGlobal('window', {
      location, history,
      addEventListener: (type: string, listener: (event: unknown) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)?.add(listener);
      },
      removeEventListener: (type: string, listener: (event: unknown) => void) => listeners.get(type)?.delete(listener),
    });
    vi.stubGlobal('document', { title: '', documentElement: { dataset: {} as Record<string, string> }, querySelectorAll: () => [] });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    return {
      location, history,
      /** Simula una modifica dell'hash da parte dell'utente (indirizzo, avanti/indietro). */
      async go(hash: string) {
        location.hash = hash;
        for (const listener of listeners.get('hashchange') ?? []) listener({});
        await new Promise((resolve) => setTimeout(resolve, 0));
      },
    };
  }

  /** Factory che registra le viste montate e i relativi rilasci. */
  function recordingFactory() {
    const dispose = vi.fn();
    const factory = vi.fn((_root: HTMLElement, _route: AppRoute, _context: ViewContext): AppView => ({ dispose }));
    return { factory, dispose };
  }

  it('porta un hash sconosciuto alla home senza nuove voci di cronologia', () => {
    const fake = fakeEnvironment('#/sconosciuta');
    const { factory } = recordingFactory();
    const root = { replaceChildren: vi.fn() } as unknown as HTMLElement;
    new AppShell(root, factory).start();
    expect(fake.history.replaceState).toHaveBeenCalledWith(null, '', '#/');
    expect(factory).toHaveBeenLastCalledWith(root, { view: 'home' }, expect.objectContaining({ notice: null }));
    expect((document.documentElement.dataset as Record<string, string>).route).toBe('home');
  });

  it('normalizza un hash non canonico e monta le viste dei set senza ricaricare', async () => {
    const fake = fakeEnvironment('#/anagrafica/');
    const { factory, dispose } = recordingFactory();
    new AppShell({ replaceChildren: vi.fn() } as unknown as HTMLElement, factory).start();
    expect(fake.history.replaceState).toHaveBeenCalledWith(null, '', '#/anagrafica');
    expect(factory).toHaveBeenLastCalledWith(expect.anything(), { view: 'registry' }, expect.anything());

    await fake.go('#/anagrafica/set-a');
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(factory).toHaveBeenLastCalledWith(expect.anything(), { view: 'set-detail', setId: 'set-a' }, expect.anything());
    expect(fake.location.reload).not.toHaveBeenCalled();
  });

  it('ricarica la pagina entrando nello spazio di lavoro della tracciatura', async () => {
    const fake = fakeEnvironment('#/tracciatura');
    const { factory } = recordingFactory();
    new AppShell({ replaceChildren: vi.fn() } as unknown as HTMLElement, factory).start();
    await fake.go('#/tracciatura/set-a');
    expect(fake.location.reload).toHaveBeenCalledTimes(1);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('dallo spazio di lavoro ogni navigazione, anche indietro, ricarica la pagina', async () => {
    const fake = fakeEnvironment('#/tracciatura/set-a');
    const { factory } = recordingFactory();
    new AppShell({ replaceChildren: vi.fn() } as unknown as HTMLElement, factory).start();
    expect(factory).toHaveBeenCalledWith(expect.anything(), { view: 'workspace', setId: 'set-a' }, expect.anything());
    await fake.go('#/tracciatura');
    expect(fake.location.reload).toHaveBeenCalledTimes(1);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('l\'editor delle vie si monta e si rilascia senza ricaricare la pagina', async () => {
    const fake = fakeEnvironment(`#/vie/${routeId}/revisioni/1`);
    const { factory, dispose } = recordingFactory();
    new AppShell({ replaceChildren: vi.fn() } as unknown as HTMLElement, factory).start();
    await fake.go('#/zone');
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(factory).toHaveBeenLastCalledWith(expect.anything(), { view: 'zones' }, expect.anything());
    expect(fake.location.reload).not.toHaveBeenCalled();
  });
});
