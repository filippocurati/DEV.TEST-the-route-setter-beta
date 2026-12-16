import { describe, expect, it } from 'vitest';
import { formatRoute, parseRoute, sameRoute, type AppRoute } from '../../src/app/router';

const zoneId = 'a'.repeat(32);
const routeId = '0123456789abcdef0123456789abcdef';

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
