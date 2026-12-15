import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  parseRoute, requiresPageReload, routeHash, setFlashNotice, startRouter, takeFlashNotice, type Route,
} from '../../src/app/router';

afterEach(() => { vi.unstubAllGlobals(); });

describe('parsing delle rotte a hash', () => {
  it.each([
    ['', { kind: 'home' }],
    ['#', { kind: 'home' }],
    ['#/', { kind: 'home' }],
    ['#/anagrafica', { kind: 'registry' }],
    ['#/anagrafica/', { kind: 'registry' }],
    ['#/anagrafica/set-rosso', { kind: 'set-detail', setId: 'set-rosso' }],
    ['#/tracciatura', { kind: 'tracing-picker' }],
    ['#/tracciatura/set-1', { kind: 'workspace', setId: 'set-1' }],
  ] as const)('riconosce %s', (hash, route) => {
    expect(parseRoute(hash)).toEqual({ route, known: true });
  });

  it.each([
    '#/sconosciuta', '#/anagrafica/Set Rosso', '#/anagrafica/-set', '#/tracciatura/set/altro',
    '#/tracciatura/%2e%2e', `#/anagrafica/${'a'.repeat(64)}`, '#/ANAGRAFICA',
  ])('porta alla home un hash sconosciuto: %s', (hash) => {
    expect(parseRoute(hash)).toEqual({ route: { kind: 'home' }, known: false });
  });

  it('costruisce hash canonici reversibili', () => {
    const routes: Route[] = [
      { kind: 'home' }, { kind: 'registry' }, { kind: 'set-detail', setId: 'a1' },
      { kind: 'tracing-picker' }, { kind: 'workspace', setId: 'b-2' },
    ];
    for (const route of routes) expect(parseRoute(routeHash(route)).route).toEqual(route);
  });

  it('richiede il ricaricamento solo entrando, uscendo o cambiando set di tracciatura', () => {
    const workspaceA: Route = { kind: 'workspace', setId: 'a' };
    expect(requiresPageReload({ kind: 'home' }, { kind: 'registry' })).toBe(false);
    expect(requiresPageReload({ kind: 'tracing-picker' }, workspaceA)).toBe(true);
    expect(requiresPageReload(workspaceA, { kind: 'tracing-picker' })).toBe(true);
    expect(requiresPageReload(workspaceA, { kind: 'workspace', setId: 'b' })).toBe(true);
    expect(requiresPageReload(workspaceA, { kind: 'workspace', setId: 'a' })).toBe(false);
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

describe('router', () => {
  /** Finta finestra con hash, cronologia e listener hashchange. */
  function fakeWindow(initialHash: string) {
    const listeners = new Set<() => void>();
    const location = {
      hash: initialHash,
      reload: vi.fn(),
      replace: vi.fn((hash: string) => { location.hash = hash; listeners.forEach(listener => listener()); }),
    };
    const history = { state: null, replaceState: vi.fn((_s: unknown, _t: string, hash: string) => { location.hash = hash; }) };
    const environment = {
      location, history,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    };
    return {
      environment: environment as unknown as Window,
      location, history,
      go(hash: string) { location.hash = hash; listeners.forEach(listener => listener()); },
    };
  }

  it('monta e smonta le viste e ricarica la pagina per lo spazio di lavoro', () => {
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const fake = fakeWindow('#/sconosciuta');
    const unmount = vi.fn();
    const mount = vi.fn(() => unmount);
    const root = { replaceChildren: vi.fn() } as unknown as HTMLElement;
    startRouter(root, mount, fake.environment);
    expect(fake.history.replaceState).toHaveBeenCalledWith(null, '', '#/');
    expect(mount).toHaveBeenLastCalledWith(root, { kind: 'home' }, expect.objectContaining({ notice: null }));

    fake.go('#/anagrafica/set-a');
    expect(unmount).toHaveBeenCalledTimes(1);
    expect(mount).toHaveBeenLastCalledWith(root, { kind: 'set-detail', setId: 'set-a' }, expect.anything());

    fake.go('#/tracciatura/set-a');
    expect(fake.location.reload).toHaveBeenCalledTimes(1);
    expect(mount).toHaveBeenCalledTimes(2);
  });

  it('dallo spazio di lavoro ogni navigazione, anche indietro, ricarica la pagina', () => {
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const fake = fakeWindow('#/tracciatura/set-a');
    const mount = vi.fn();
    startRouter({ replaceChildren: vi.fn() } as unknown as HTMLElement, mount, fake.environment);
    expect(mount).toHaveBeenCalledWith(expect.anything(), { kind: 'workspace', setId: 'set-a' }, expect.anything());
    fake.go('#/tracciatura');
    expect(fake.location.reload).toHaveBeenCalledTimes(1);
    expect(mount).toHaveBeenCalledTimes(1);
  });
});
