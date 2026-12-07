/** Schermate dell'interfaccia (§9.1), indirizzate con il frammento dell'URL. */
export type Route = { screen: 'sessions' } | { screen: 'new' } | { screen: 'identify'; sessionId: string };

/** Interpreta il frammento (<code>#/</code>, <code>#/nuova</code>, <code>#/sessione/&lt;id&gt;</code>). */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '');
  if (path === '/nuova') {
    return { screen: 'new' };
  }
  const match = /^\/sessione\/([^/]+)$/.exec(path);
  if (match) {
    return { screen: 'identify', sessionId: decodeURIComponent(match[1]) };
  }
  return { screen: 'sessions' };
}

/** Frammento di una schermata. */
export function routeHash(route: Route): string {
  switch (route.screen) {
    case 'sessions':
      return '#/';
    case 'new':
      return '#/nuova';
    case 'identify':
      return `#/sessione/${encodeURIComponent(route.sessionId)}`;
  }
}
