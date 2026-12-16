/** Viste raggiungibili tramite l'hash dell'indirizzo. */
export type AppRoute =
  | { readonly view: 'home' }
  | { readonly view: 'zones' }
  | { readonly view: 'zone'; readonly zoneId: string }
  | { readonly view: 'new-route'; readonly zoneId: string | null }
  | { readonly view: 'route'; readonly routeId: string }
  | { readonly view: 'editor'; readonly routeId: string; readonly revision: number }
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
];

/**
 * Interpreta l'hash (`#/zone/...`) in una vista. Barre finali e iniziali sono tollerate;
 * identificativi non conformi producono `not-found`, cosi nessun valore arbitrario arriva alle API.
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
    case 'not-found': return '#/';
  }
}

/** Confronta due viste per decidere se una navigazione cambia davvero pagina. */
export function sameRoute(left: AppRoute, right: AppRoute): boolean {
  return formatRoute(left) === formatRoute(right) && left.view === right.view;
}
