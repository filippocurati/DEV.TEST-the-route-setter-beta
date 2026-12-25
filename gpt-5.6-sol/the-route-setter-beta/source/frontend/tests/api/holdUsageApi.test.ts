import { afterEach, describe, expect, it, vi } from 'vitest';
import { availabilityLabel, fetchHoldUsage, placedHolds, usageLabel, type HoldUsage } from '../../src/api/holdUsageApi';

const usage: HoldUsage = {
  setId: 'set-rosso', holdId: 'Hold1', routeId: 'fedcba9876543210fedcba9876543210', routeName: 'Diedro', zoneName: 'Strapiombo',
  revision: 1, status: 'Completata',
};

/** Simula la risposta del backend. */
function mockFetch(body: unknown) {
  const mock = vi.fn(async (_url: string) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', mock);
  return mock;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('uso delle prese', () => {
  it('chiede tutti i set oppure uno solo', async () => {
    const mock = mockFetch([usage]);
    await expect(fetchHoldUsage()).resolves.toMatchObject([usage]);
    await fetchHoldUsage('set-rosso');
    expect(mock.mock.calls.map(([url]) => url)).toEqual(['/api/hold-usage', '/api/hold-usage?setId=set-rosso']);
  });

  it.each([
    ['non elenco', {}],
    ['presa non valida', [{ ...usage, holdId: '../x' }]],
    ['stato sconosciuto', [{ ...usage, status: 'Altro' }]],
    ['via non valida', [{ ...usage, routeId: 'x' }]],
  ])('rifiuta una risposta non valida: %s', async (_name, body) => {
    mockFetch(body);
    await expect(fetchHoldUsage()).rejects.toMatchObject({ category: 'Parsing' });
  });

  it('considera usate solo le prese in vie completate o montate dello stesso set', () => {
    const mounted = { ...usage, revision: 1, status: 'Montata' as const };
    const placed = placedHolds([
      usage, mounted, { ...usage, revision: 3 },
      { ...usage, holdId: 'Hold2', status: 'InCorso' },
      { ...usage, holdId: 'Hold3', setId: 'set-blu' },
    ], 'set-rosso');
    expect([...placed]).toEqual([['Hold1', mounted]]);
    expect(usageLabel(mounted)).toBe('In uso: Diedro');
  });

  it('descrive la disponibilita sul totale', () => {
    expect([availabilityLabel(0, 0), availabilityLabel(1, 0), availabilityLabel(6, 2), availabilityLabel(2, 2)])
      .toEqual(['0 prese', '1 di 1 disponibile', '4 di 6 disponibili', '0 di 2 disponibili']);
  });
});
