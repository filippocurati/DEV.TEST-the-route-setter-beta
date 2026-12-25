import { afterEach, describe, expect, it, vi } from 'vitest';
import { httpStatusOf } from '../../src/api/http';
import {
  changeRevisionStatus,
  createRoute,
  createZone,
  deleteZone,
  fetchPlacedHolds,
  fetchRevision,
  fetchRoute,
  fetchZoneRoutes,
  fetchZones,
  parseRevision,
  parseRouteDetail,
  parseZone,
  saveRevisionContent,
  updateRoute,
  uploadRevisionPreview,
  uploadZonePhoto,
  validateZonePhoto,
} from '../../src/api/routeApi';

const zoneId = '0123456789abcdef0123456789abcdef';
const routeId = 'fedcba9876543210fedcba9876543210';
// Forma reale di DateTimeOffset serializzato da ASP.NET Core (7 cifre frazionarie).
const at = '2026-12-16T10:15:30.1234567+00:00';
const zone = {
  id: zoneId, name: 'Strapiombo', description: 'Parete nord', photoUrl: `/api/zones/${zoneId}/photo?v=638700000000000000`,
  routeCount: 2, createdAt: at, updatedAt: at,
};
const hold = {
  holdId: 'Hold1', physicalState: 'attached', position: [0.1, 1.2, 0.3], rotation: [0, 0, 0, 1],
  attachmentNormal: [0, 0, 1], contactPoint: [0.1, 1.2, 0.25], contactFeatureId: 12, twistRadians: 0.5,
};
const revisionSummary = {
  number: 1, status: 'Montata', version: 4, holdCount: 1, previewUrl: `/api/routes/${routeId}/revisions/1/preview?v=4`,
  supersededBy: null, createdAt: at, updatedAt: at, statusHistory: [{ status: 'InCorso', at }, { status: 'Montata', at }],
};
const routeDetail = {
  id: routeId, zoneId, name: 'Diedro', description: '', status: 'Montata', openRevision: { number: 2, status: 'InCorso' },
  currentRevision: 1, previewUrl: null, holdCount: 1, createdAt: at, updatedAt: at,
  revisions: [{ ...revisionSummary, number: 2, status: 'InCorso', previewUrl: null, statusHistory: [{ status: 'InCorso', at }] }, revisionSummary],
};
const revision = {
  routeId, number: 1, status: 'InCorso', version: 3, createdAt: at, updatedAt: at, statusHistory: [{ status: 'InCorso', at }],
  supersededBy: null, camera: { position: [0, 1.5, 4], target: [0, 1.5, 0] }, holds: [hold],
};
const errorBody = (message: string) => JSON.stringify({ errorId: 'a'.repeat(32), requestId: 'req-1', message });

afterEach(() => { vi.unstubAllGlobals(); });

/** Sostituisce fetch con una risposta fissa e restituisce il mock. */
function respond(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('client API anagrafica: risposte valide', () => {
  it('legge zone, vie, dettaglio, revisione e prese delle altre vie', async () => {
    respond([zone]);
    await expect(fetchZones()).resolves.toEqual([zone]);
    const { revisions: _omit, ...summary } = routeDetail;
    respond([summary]);
    await expect(fetchZoneRoutes(zoneId)).resolves.toHaveLength(1);
    respond(routeDetail);
    const detail = await fetchRoute(routeId);
    expect(detail.revisions.map((item) => item.number)).toEqual([1, 2]);
    respond(revision);
    await expect(fetchRevision(routeId, 1)).resolves.toEqual(revision);
    const placed = respond([{ routeId, routeName: 'Diedro', revision: 1, status: 'Montata', holds: [hold] }]);
    await expect(fetchPlacedHolds(zoneId, routeId)).resolves.toHaveLength(1);
    expect(placed).toHaveBeenCalledWith(`/api/zones/${zoneId}/placed-holds?excludeRouteId=${routeId}`, expect.objectContaining({ cache: 'no-store' }));
  });

  it('invia il contenuto con expectedVersion e i binari come corpo grezzo', async () => {
    const fetchMock = respond({ ...revision, version: 4 });
    const saved = await saveRevisionContent(routeId, 1, 3, { camera: revision.camera as never, holds: [hold as never] });
    expect(saved.version).toBe(4);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/routes/${routeId}/revisions/1`);
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ expectedVersion: 3, camera: revision.camera, holds: [hold] });

    const preview = respond(revisionSummary);
    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    await uploadRevisionPreview(routeId, 1, blob);
    expect(preview.mock.calls[0][1]).toMatchObject({ method: 'PUT', body: blob, headers: { 'Content-Type': 'image/jpeg' } });

    const photo = respond(zone);
    const png = new Blob([new Uint8Array([0x89, 0x50])], { type: 'image/png' });
    await uploadZonePhoto(zoneId, png);
    expect(photo.mock.calls[0][1]).toMatchObject({ method: 'PUT', body: png, headers: { 'Content-Type': 'image/png' } });

    const status = respond(routeDetail);
    await changeRevisionStatus(routeId, 2, 'Completata', 7);
    expect(JSON.parse(status.mock.calls[0][1].body)).toEqual({ target: 'Completata', expectedVersion: 7 });
  });
});

describe('numero della catena', () => {
  it('lo legge da sommari e dettagli; vuoto per le vie salvate prima della sua introduzione', async () => {
    const { revisions: _omit, ...summary } = routeDetail;
    respond([{ ...summary, chainNumber: '12A' }, summary]);
    const routes = await fetchZoneRoutes(zoneId);
    expect(routes.map((item) => item.chainNumber)).toEqual(['12A', '']);
    respond({ ...routeDetail, chainNumber: '7' });
    await expect(fetchRoute(routeId)).resolves.toMatchObject({ chainNumber: '7' });
    respond(routeDetail);
    await expect(fetchRoute(routeId)).resolves.toMatchObject({ chainNumber: '' });
  });

  it('lo invia in creazione e modifica della via', async () => {
    const created = respond({ ...routeDetail, chainNumber: '3' });
    await createRoute(zoneId, { name: 'Diedro', description: '', chainNumber: '3', holdSetId: 'set-rosso' });
    expect(created.mock.calls[0][0]).toBe(`/api/zones/${zoneId}/routes`);
    expect(JSON.parse(created.mock.calls[0][1].body)).toEqual({ name: 'Diedro', description: '', chainNumber: '3', holdSetId: 'set-rosso' });
    const updated = respond(routeDetail);
    await updateRoute(routeId, { name: 'Diedro', description: 'x', chainNumber: '' });
    expect(updated.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(updated.mock.calls[0][1].body)).toEqual({ name: 'Diedro', description: 'x', chainNumber: '' });
  });

  it.each([12, null, 'x'.repeat(21)])('rifiuta un numero della catena malformato: %j', (chainNumber) => {
    expect(parseRouteDetail({ ...routeDetail, chainNumber })).toBeNull();
  });
});

describe('set di prese della via', () => {
  it('lo legge da vie e prese delle altre vie; null per le vie sul catalogo legacy', async () => {
    respond({ ...routeDetail, holdSetId: 'set-rosso' });
    await expect(fetchRoute(routeId)).resolves.toMatchObject({ holdSetId: 'set-rosso' });
    respond(routeDetail);
    await expect(fetchRoute(routeId)).resolves.toMatchObject({ holdSetId: null });
    const entry = { routeId, routeName: 'Diedro', revision: 1, status: 'Montata', holds: [hold] };
    respond([{ ...entry, holdSetId: 'set-blu' }, { ...entry, holdSetId: null }]);
    expect((await fetchPlacedHolds(zoneId)).map((item) => item.holdSetId)).toEqual(['set-blu', null]);
  });

  it.each([7, '', '../holds', 'Set Rosso'])('rifiuta un set malformato: %j', (holdSetId) => {
    expect(parseRouteDetail({ ...routeDetail, holdSetId })).toBeNull();
  });
});

describe('client API anagrafica: errori', () => {
  it('mostra il messaggio italiano dei 409 e conserva lo stato HTTP', async () => {
    respond(errorBody('La via e stata modificata nel frattempo: ricaricarla prima di continuare.'), 409);
    const failure = await saveRevisionContent(routeId, 1, 1, { camera: null, holds: [] }).catch((error: unknown) => error);
    expect(failure).toMatchObject({ publicMessage: 'La via e stata modificata nel frattempo: ricaricarla prima di continuare.' });
    expect(httpStatusOf(failure)).toBe(409);
    respond(errorBody('La zona contiene vie: non puo essere eliminata.'), 409);
    await expect(deleteZone(zoneId)).rejects.toMatchObject({ publicMessage: 'La zona contiene vie: non puo essere eliminata.' });
  });

  it('non mostra testi remoti per stati non dichiarati o testi non sicuri', async () => {
    respond(errorBody('RAW_SECRET stack'), 500);
    await expect(fetchZones()).rejects.toMatchObject({ publicMessage: 'Impossibile caricare le zone.' });
    respond(errorBody('Vedi https://private.invalid/x'), 409);
    await expect(createZone({ name: 'x', description: '' })).rejects.toMatchObject({ publicMessage: 'Impossibile creare la zona.' });
    respond(errorBody('C:\\segreto\\file'), 400);
    await expect(createZone({ name: 'x', description: '' })).rejects.toMatchObject({ publicMessage: 'Impossibile creare la zona.' });
  });

  it('traduce 404 e 413 della foto in messaggi comprensibili', async () => {
    respond(errorBody('La richiesta supera le dimensioni consentite.'), 413);
    await expect(uploadZonePhoto(zoneId, new Blob(['x'], { type: 'image/jpeg' })))
      .rejects.toMatchObject({ publicMessage: expect.stringContaining('10 MB') });
    respond(errorBody('Formato immagine non supportato: usare JPEG, PNG o WebP.'), 400);
    await expect(uploadZonePhoto(zoneId, new Blob(['x'], { type: 'image/jpeg' })))
      .rejects.toMatchObject({ publicMessage: 'Formato immagine non supportato: usare JPEG, PNG o WebP.' });
    respond(errorBody('La risorsa richiesta non e disponibile.'), 404);
    await expect(fetchRoute(routeId)).rejects.toMatchObject({ publicMessage: expect.stringContaining('non trovato') });
  });

  it('non effettua richieste con identificativi non validi', async () => {
    const fetchMock = respond(zone);
    await expect(fetchRoute('../zones')).rejects.toBeTruthy();
    await expect(fetchRevision(routeId, 0)).rejects.toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('validazione delle risposte', () => {
  it.each([
    null, [], { ...zone, id: 'ZONA' }, { ...zone, name: '' }, { ...zone, photoUrl: 'https://evil.test/x.jpg' },
    { ...zone, photoUrl: 'javascript:alert(1)' }, { ...zone, photoUrl: '//evil.test/x' }, { ...zone, routeCount: -1 },
    { ...zone, createdAt: 'ieri' }, { ...zone, description: null },
  ])('rifiuta zone malformate: %j', (value) => {
    expect(parseZone(value)).toBeNull();
  });

  it.each([
    { ...routeDetail, status: 'Finita' },
    { ...routeDetail, revisions: [] },
    { ...routeDetail, revisions: [revisionSummary, revisionSummary] },
    { ...routeDetail, openRevision: { number: 0, status: 'InCorso' } },
    { ...routeDetail, previewUrl: '/static/x.jpg' },
    { ...routeDetail, revisions: [{ ...revisionSummary, statusHistory: [{ status: 'InCorso' }] }] },
  ])('rifiuta dettagli via malformati (%#)', (value) => {
    expect(parseRouteDetail(value)).toBeNull();
  });

  it.each([
    { ...revision, holds: [hold, hold] },
    { ...revision, holds: [{ ...hold, holdId: '<b>' }] },
    { ...revision, holds: [{ ...hold, position: [0, 1] }] },
    { ...revision, holds: [{ ...hold, rotation: [0, 0, 0, 'x'] }] },
    { ...revision, holds: [{ ...hold, physicalState: 'flying' }] },
    { ...revision, holds: [{ ...hold, twistRadians: undefined }] },
    { ...revision, camera: { position: [0, 1], target: [0, 0, 0] } },
    { ...revision, holds: Array.from({ length: 501 }, (_, index) => ({ ...hold, holdId: `Hold${index}` })) },
  ])('rifiuta revisioni malformate (%#)', (value) => {
    expect(parseRevision(value)).toBeNull();
  });

  it('una risposta malformata diventa un errore di parsing pubblico', async () => {
    respond([{ ...zone, photoUrl: 'https://evil.test/x.jpg' }]);
    await expect(fetchZones()).rejects.toMatchObject({ category: 'Parsing', publicMessage: 'Elenco delle zone non valido.' });
  });

  it('verifica la foto prima dell\'invio', () => {
    expect(validateZonePhoto({ type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(validateZonePhoto({ type: 'image/webp', size: 10 * 1024 * 1024 })).toBeNull();
    expect(validateZonePhoto({ type: 'image/gif', size: 1000 })).toMatch(/JPEG, PNG o WebP/);
    expect(validateZonePhoto({ type: 'image/png', size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
    expect(validateZonePhoto({ type: 'image/png', size: 0 })).toMatch(/vuoto/);
  });
});
