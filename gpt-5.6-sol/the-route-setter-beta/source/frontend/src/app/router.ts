import { isValidHoldSetId } from '../api/holdApi';

/**
 * Viste raggiungibili tramite l'hash dell'indirizzo: anagrafica zone e vie con il relativo editor,
 * anagrafica dei set di prese e tracciatura libera con un set.
 */
export type AppRoute =
  | { readonly view: 'home' }
  | { readonly view: 'zones' }
  | { readonly view: 'zone'; readonly zoneId: string }
  | { readonly view: 'new-route'; readonly zoneId: string | null }
  | { readonly view: 'route'; readonly routeId: string }
  | { readonly view: 'editor'; readonly routeId: string; readonly revision: number }
  | { readonly view: 'registry' }
  | { readonly view: 'set-detail'; readonly setId: string }
  | { readonly view: 'tracing-picker' }
  | { readonly view: 'workspace'; readonly setId: string }
  | { readonly view: 'not-found' };

const ID = '([a-f\\d]{32})';
const PATTERNS: ReadonlyArray<readonly [RegExp, (match: RegExpMatchArray) => AppRoute | null]> = [
  [/^$/, () => ({ view: 'home' })],
  [/^zone$/, () => ({ view: 'zones' })],
  [new RegExp(`^zone/${ID}$`), (match) => ({ view: 'zone', zoneId: match[1] })],
  [/^nuova-via$/, () => ({ view: 'new-route', zoneId: null })],
  [new RegExp(`^nuova-via/${ID}$`), (match) => ({ view: 'new-route', zoneId: match[1] })],
  [new RegExp(`^vie/${ID}$`), (match) => ({ view: 'route', routeId: match[1] })],
  [new RegExp(`^vie/${ID}/revisioni/([1-9]\\d{0,8})$`), (match) => ({ view: 'editor', routeId: match[1], revision: Number(match[2]) })],
  [/^anagrafica$/, () => ({ view: 'registry' })],
  [/^anagrafica\/([^/]+)$/, (match) => (isValidHoldSetId(match[1]) ? { view: 'set-detail', setId: match[1] } : null)],
  [/^tracciatura$/, () => ({ view: 'tracing-picker' })],
  [/^tracciatura\/([^/]+)$/, (match) => (isValidHoldSetId(match[1]) ? { view: 'workspace', setId: match[1] } : null)],
];

/**
 * Interpreta l'hash (`#/zone/...`, `#/anagrafica/...`) in una vista. Barre finali e iniziali sono tollerate;
 * identificativi non conformi producono `not-found`, cosi nessun valore arbitrario arriva alle API.
 * La shell porta `not-found` alla home senza creare voci di cronologia.
 */
export function parseRoute(hash: string): AppRoute {
  const path = hash.replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '');
  for (const [pattern, build] of PATTERNS) {
    const match = path.match(pattern);
    if (match) return build(match) ?? { view: 'not-found' };
  }
  return { view: 'not-found' };
}

/** Produce l'hash canonico di una vista; `parseRoute(formatRoute(r))` restituisce `r`. */
export function formatRoute(route: AppRoute): string {
  switch (route.view) {
    case 'home': return '#/';
    case 'zones': return '#/zone';
    case 'zone': return `#/zone/${route.zoneId}`;
    case 'new-route': return route.zoneId ? `#/nuova-via/${route.zoneId}` : '#/nuova-via';
    case 'route': return `#/vie/${route.routeId}`;
    case 'editor': return `#/vie/${route.routeId}/revisioni/${route.revision}`;
    case 'registry': return '#/anagrafica';
    case 'set-detail': return `#/anagrafica/${route.setId}`;
    case 'tracing-picker': return '#/tracciatura';
    case 'workspace': return `#/tracciatura/${route.setId}`;
    case 'not-found': return '#/';
  }
}

/** Confronta due viste per decidere se una navigazione cambia davvero pagina. */
export function sameRoute(left: AppRoute, right: AppRoute): boolean {
  return formatRoute(left) === formatRoute(right) && left.view === right.view;
}

/**
 * Lo spazio di lavoro della tracciatura con un set possiede WebGL, Rapier e listener globali per l'intera
 * pagina: entrarci, uscirne o cambiare set richiede una pagina nuova, cosi nessuna risorsa o stato della
 * sessione precedente sopravvive. L'editor delle vie invece si rilascia con la vista e non ricarica.
 */
export function requiresPageReload(previous: AppRoute, next: AppRoute): boolean {
  if (sameRoute(previous, next)) return false;
  return previous.view === 'workspace' || next.view === 'workspace';
}

const NOTICE_KEY = 'route-setter:notice';

/** Avviso trasferito alla vista successiva, anche attraverso un ricaricamento della pagina. */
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
