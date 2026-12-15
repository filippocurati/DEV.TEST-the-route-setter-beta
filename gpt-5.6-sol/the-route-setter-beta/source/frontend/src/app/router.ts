import { isValidHoldSetId } from '../api/holdApi';

/** Rotte dell'applicazione, gestite con il frammento hash dell'URL. */
export type Route =
  | { readonly kind: 'home' }
  | { readonly kind: 'registry' }
  | { readonly kind: 'set-detail'; readonly setId: string }
  | { readonly kind: 'tracing-picker' }
  | { readonly kind: 'workspace'; readonly setId: string };

/** Risultato del parsing: la rotta e se l'hash originale era riconosciuto. */
export interface ParsedRoute {
  readonly route: Route;
  readonly known: boolean;
}

/** Converte l'hash (es. `#/anagrafica/set-a`) nella rotta; hash sconosciuti portano alla home. */
export function parseRoute(hash: string): ParsedRoute {
  const path = hash.replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '');
  const segments = path === '' ? [] : path.split('/');
  const [section, setId, ...rest] = segments;
  if (segments.length === 0) return { route: { kind: 'home' }, known: true };
  if (rest.length === 0) {
    if (section === 'anagrafica') {
      if (setId === undefined) return { route: { kind: 'registry' }, known: true };
      if (isValidHoldSetId(setId)) return { route: { kind: 'set-detail', setId }, known: true };
    }
    if (section === 'tracciatura') {
      if (setId === undefined) return { route: { kind: 'tracing-picker' }, known: true };
      if (isValidHoldSetId(setId)) return { route: { kind: 'workspace', setId }, known: true };
    }
  }
  return { route: { kind: 'home' }, known: false };
}

/** Costruisce l'hash canonico di una rotta. */
export function routeHash(route: Route): string {
  switch (route.kind) {
    case 'home': return '#/';
    case 'registry': return '#/anagrafica';
    case 'set-detail': return `#/anagrafica/${route.setId}`;
    case 'tracing-picker': return '#/tracciatura';
    case 'workspace': return `#/tracciatura/${route.setId}`;
  }
}

/** Confronta due rotte per tipo e set. */
export function sameRoute(a: Route, b: Route): boolean {
  return routeHash(a) === routeHash(b);
}

/**
 * Lo spazio di lavoro possiede WebGL, Rapier e listener globali: entrarci, uscirne o cambiare set
 * richiede una pagina nuova, cosi nessuna risorsa o stato della sessione precedente sopravvive.
 */
export function requiresPageReload(previous: Route, next: Route): boolean {
  if (sameRoute(previous, next)) return false;
  return previous.kind === 'workspace' || next.kind === 'workspace';
}

const NOTICE_KEY = 'route-setter:notice';

/** Avviso trasferito alla vista successiva. */
export interface FlashNotice {
  readonly message: string;
  readonly tone: 'info' | 'error' | 'success';
}

/** Memorizza un avviso da mostrare nella prossima vista, anche attraverso un ricaricamento. */
export function setFlashNotice(message: string, tone: FlashNotice['tone'] = 'info'): void {
  try {
    sessionStorage.setItem(NOTICE_KEY, JSON.stringify({ message, tone }));
  } catch {
    // Storage non disponibile: l'avviso viene perso senza bloccare la navigazione.
  }
}

/** Legge e rimuove l'avviso in sospeso, scartando contenuti non conformi. */
export function takeFlashNotice(): FlashNotice | null {
  try {
    const raw = sessionStorage.getItem(NOTICE_KEY);
    sessionStorage.removeItem(NOTICE_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const { message, tone } = value as Record<string, unknown>;
    if (typeof message !== 'string' || !['info', 'error', 'success'].includes(tone as string)) return null;
    return { message: message.slice(0, 300), tone: tone as FlashNotice['tone'] };
  } catch {
    return null;
  }
}

/** Contesto passato a ogni vista. */
export interface ViewContext {
  /** Naviga verso una rotta; `replace` sostituisce la voce corrente della cronologia. */
  navigate(route: Route, replace?: boolean): void;
  /** Avviso da mostrare all'apertura della vista (es. set non trovato). */
  readonly notice: FlashNotice | null;
}

/** Monta una vista nel contenitore e restituisce la funzione di smontaggio. */
export type ViewMount = (root: HTMLElement, route: Route, context: ViewContext) => (() => void) | void;

/** Avvia il router a hash: monta la vista corrente e reagisce ai cambi di hash (anche avanti/indietro). */
export function startRouter(root: HTMLElement, mount: ViewMount, environment: Window = window): () => void {
  let current: Route | null = null;
  let unmount: (() => void) | void;

  /** Imposta l'hash: il cambio viene poi gestito dal listener hashchange. */
  function navigate(route: Route, replace = false): void {
    const hash = routeHash(route);
    if (replace) environment.location.replace(hash);
    else environment.location.hash = hash;
  }

  /** Allinea la vista all'hash corrente. */
  function render(): void {
    const parsed = parseRoute(environment.location.hash);
    const next = parsed.route;
    if (!parsed.known || environment.location.hash !== routeHash(next)) {
      // Normalizza hash sconosciuti o non canonici senza creare voci di cronologia.
      environment.history.replaceState(environment.history.state, '', routeHash(next));
    }
    if (current && sameRoute(current, next)) return;
    if (current && requiresPageReload(current, next)) {
      environment.location.reload();
      return;
    }
    try {
      unmount?.();
    } catch {
      // Lo smontaggio non deve impedire la vista successiva.
    }
    current = next;
    root.replaceChildren();
    unmount = mount(root, next, { navigate, notice: takeFlashNotice() });
  }

  environment.addEventListener('hashchange', render);
  render();
  return () => {
    environment.removeEventListener('hashchange', render);
    unmount?.();
  };
}
