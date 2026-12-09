/** Schermate dell'interfaccia (§9.1), indirizzate con il frammento dell'URL. */
export type Route =
  | { screen: 'sessions' }
  | { screen: 'new' }
  | { screen: 'identify'; sessionId: string }
  | { screen: 'holds'; sessionId: string; holdId: number | null }
  | { screen: 'export'; sessionId: string };

/**
 * Interpreta il frammento: <code>#/</code>, <code>#/nuova</code>, <code>#/sessione/&lt;id&gt;</code> (Identificazione),
 * <code>#/sessione/&lt;id&gt;/prese[/&lt;presa&gt;]</code>, <code>#/sessione/&lt;id&gt;/esporta</code>.
 */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '');
  if (path === '/nuova') {
    return { screen: 'new' };
  }
  const match = /^\/sessione\/([^/]+)(?:\/(prese|esporta)(?:\/(\d+))?)?$/.exec(path);
  if (match) {
    const sessionId = decodeURIComponent(match[1]);
    if (match[2] === 'prese') {
      return { screen: 'holds', sessionId, holdId: match[3] ? Number(match[3]) : null };
    }
    if (match[2] === 'esporta' && !match[3]) {
      return { screen: 'export', sessionId };
    }
    if (!match[2]) {
      return { screen: 'identify', sessionId };
    }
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
    case 'holds':
      return `#/sessione/${encodeURIComponent(route.sessionId)}/prese${route.holdId != null ? `/${route.holdId}` : ''}`;
    case 'export':
      return `#/sessione/${encodeURIComponent(route.sessionId)}/esporta`;
  }
}
