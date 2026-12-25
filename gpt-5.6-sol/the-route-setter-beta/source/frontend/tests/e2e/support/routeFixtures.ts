import { expect, type APIRequestContext, type Page } from '@playwright/test';
import type { WallSceneDebug } from '../../../src/scene/wallScene';

/** Zona e via create tramite API per un test. */
export interface TestRoute {
  readonly zoneId: string;
  readonly zoneName: string;
  readonly routeId: string;
  readonly routeName: string;
}

let sequence = 0;

/** Nome univoco nell'archivio temporaneo condiviso dalla suite. */
export function uniqueName(prefix: string): string {
  sequence += 1;
  return `${prefix} ${Date.now().toString(36)}-${sequence}`;
}

/** Crea una zona tramite API e ne restituisce il JSON. */
export async function createZoneApi(request: APIRequestContext, name = uniqueName('Zona E2E'), description = '') {
  const response = await request.post('/api/zones', { data: { name, description } });
  expect(response.status(), 'creazione zona di test').toBe(201);
  return await response.json() as { id: string; name: string; routeCount: number; photoUrl: string | null };
}

/** Crea una via (revisione 1 in corso, vuota) tramite API; senza set usa il catalogo legacy. */
export async function createRouteApi(
  request: APIRequestContext, zoneId: string, name = uniqueName('Via E2E'), description = '', holdSetId: string | null = null,
) {
  const response = await request.post(`/api/zones/${zoneId}/routes`, { data: { name, description, holdSetId } });
  expect(response.status(), 'creazione via di test').toBe(201);
  return await response.json() as RouteDetailJson;
}

/** Forma minima del dettaglio via usata dai test. */
export interface RouteDetailJson {
  readonly id: string;
  readonly zoneId: string;
  readonly name: string;
  readonly description: string;
  readonly chainNumber: string;
  readonly status: string;
  readonly previewUrl: string | null;
  readonly revisions: ReadonlyArray<{ readonly number: number; readonly status: string; readonly version: number; readonly supersededBy: number | null; readonly previewUrl: string | null }>;
}

/** Crea zona (se non indicata) e via per un test. */
export async function createTestRoute(request: APIRequestContext, options: { zoneId?: string; routeName?: string } = {}): Promise<TestRoute> {
  const zone = options.zoneId
    ? { id: options.zoneId, name: '' }
    : await createZoneApi(request);
  const route = await createRouteApi(request, zone.id, options.routeName);
  return { zoneId: zone.id, zoneName: zone.name, routeId: route.id, routeName: route.name };
}

/** Indirizzo dell'editor di una revisione, con query facoltativa (ad esempio `?performance=1`). */
export function editorUrl(routeId: string, revision = 1, query = ''): string {
  return `/${query}#/vie/${routeId}/revisioni/${revision}`;
}

/**
 * Crea una via vuota in una zona nuova e apre direttamente il suo editor, come faceva la vecchia pagina unica.
 * Non attende la scena: ogni spec mantiene le proprie attese (ad esempio `Parete pronta`).
 */
export async function openRouteEditor(page: Page, options: { query?: string; zoneId?: string } = {}): Promise<TestRoute> {
  const route = await createTestRoute(page.request, { zoneId: options.zoneId });
  await page.goto(editorUrl(route.routeId, 1, options.query ?? ''));
  return route;
}

/** Attende che l'editor abbia ripristinato la via, caricato le ombre e il catalogo. */
export async function waitEditorReady(page: Page): Promise<void> {
  await expect(page.locator('[data-editor]')).toHaveAttribute('data-editor-state', 'ready', { timeout: 120_000 });
}

/** Snapshot diagnostico della scena. */
export async function sceneState(page: Page): Promise<WallSceneDebug> {
  return page.evaluate(() => window.__ROUTE_SETTER_SCENE__!);
}

/** Aggiunge una presa dal catalogo e attende la conferma. */
export async function addHoldFromCatalog(page: Page, holdId: string, name = holdId): Promise<void> {
  await page.locator(`[data-hold-id="${holdId}"]`).getByRole('button', { name: 'Utilizza' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText(`${name} aggiunta alla scena.`, { timeout: 120_000 });
}

/** Aggancia la presa selezionata al centro del canvas. */
export async function attachSelectedAtCenter(page: Page, holdId: string, offset = { x: 0.5, y: 0.5 }): Promise<void> {
  await page.getByRole('toolbar', { name: 'Azioni presa selezionata' }).getByRole('button', { name: 'Aggancia', exact: true }).click();
  const box = (await page.locator('[data-scene-canvas]').boundingBox())!;
  const x = box.x + box.width * offset.x;
  const y = box.y + box.height * offset.y;
  await page.mouse.move(x, y);
  await expect.poll(async () => (await sceneState(page)).previewObjectCount).toBe(1);
  await page.mouse.click(x, y);
  await expect.poll(async () => (await sceneState(page)).holdStates[holdId]?.physicalState).toBe('attached');
}

/** Legge il dettaglio della via tramite API. */
export async function fetchRouteApi(request: APIRequestContext, routeId: string): Promise<RouteDetailJson> {
  const response = await request.get(`/api/routes/${routeId}`);
  expect(response.ok()).toBe(true);
  return await response.json() as RouteDetailJson;
}

/** Posa salvata minima di una presa per i test. */
export interface HoldPlacementJson {
  readonly holdId: string;
  readonly physicalState: 'attached' | 'detached';
  readonly position: readonly number[];
  readonly rotation: readonly number[];
  readonly attachmentNormal: readonly number[] | null;
  readonly contactPoint: readonly number[] | null;
  readonly contactFeatureId: number | null;
  readonly twistRadians: number;
}

/** Presa agganciata in una posa arbitraria: il ripristino non valida le pose salvate. */
export function attachedHold(holdId: string, position: readonly number[] = [0, 1.5, 0.6]): HoldPlacementJson {
  return {
    holdId, physicalState: 'attached', position, rotation: [0, 0, 0, 1],
    attachmentNormal: [0, 0, 1], contactPoint: [position[0], position[1], position[2] - 0.02], contactFeatureId: 0, twistRadians: 0,
  };
}

/** Presa non agganciata in una posa arbitraria. */
export function detachedHold(holdId: string, position: readonly number[] = [0, 1.5, 1.2]): HoldPlacementJson {
  return {
    holdId, physicalState: 'detached', position, rotation: [0, 0, 0, 1],
    attachmentNormal: null, contactPoint: null, contactFeatureId: null, twistRadians: 0,
  };
}

/** Sostituisce il contenuto di una revisione in corso tramite API. */
export async function putRevisionContentApi(
  request: APIRequestContext,
  routeId: string,
  revision: number,
  holds: readonly HoldPlacementJson[],
): Promise<number> {
  const current = await (await request.get(`/api/routes/${routeId}/revisions/${revision}`)).json() as { version: number };
  const response = await request.put(`/api/routes/${routeId}/revisions/${revision}`, {
    data: { expectedVersion: current.version, camera: null, holds },
  });
  expect(response.status(), 'salvataggio contenuto di test').toBe(200);
  return (await response.json() as { version: number }).version;
}

/** Legge le prese salvate di una revisione tramite API. */
export async function revisionHoldsApi(request: APIRequestContext, routeId: string, revision: number): Promise<HoldPlacementJson[]> {
  const response = await request.get(`/api/routes/${routeId}/revisions/${revision}`);
  expect(response.ok()).toBe(true);
  return (await response.json() as { holds: HoldPlacementJson[] }).holds;
}

/** Salva uno screenshot solo se E2E_SCREENSHOT_DIR e impostata (fuori dal repository). */
export async function screenshot(page: Page, name: string): Promise<void> {
  const directory = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.E2E_SCREENSHOT_DIR;
  if (!directory) return;
  await page.screenshot({ path: `${directory}/${name}.png`, fullPage: false });
}

/** PNG valido disegnato dal browser, usato come foto di zona. */
export async function samplePng(page: Page): Promise<{ name: string; mimeType: string; buffer: never }> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const context = canvas.getContext('2d')!;
    const gradient = context.createLinearGradient(0, 0, 320, 240);
    gradient.addColorStop(0, '#3d5a4a');
    gradient.addColorStop(1, '#c98a4b');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 320, 240);
    context.fillStyle = '#f2e6d0';
    for (let index = 0; index < 18; index += 1) {
      context.beginPath();
      context.arc(30 + (index * 53) % 280, 30 + (index * 37) % 190, 8 + (index % 4) * 3, 0, Math.PI * 2);
      context.fill();
    }
    return canvas.toDataURL('image/png');
  });
  const bufferType = (globalThis as unknown as { Buffer: { from(data: string, encoding: string): unknown } }).Buffer;
  return { name: 'zona.png', mimeType: 'image/png', buffer: bufferType.from(dataUrl.split(',')[1], 'base64') as never };
}

/** Porta una revisione allo stato indicato tramite API, rileggendo la versione corrente. */
export async function setRevisionStatusApi(request: APIRequestContext, routeId: string, revision: number, target: string): Promise<void> {
  const detail = await fetchRouteApi(request, routeId);
  const version = detail.revisions.find((candidate) => candidate.number === revision)!.version;
  const response = await request.post(`/api/routes/${routeId}/revisions/${revision}/status`, { data: { target, expectedVersion: version } });
  expect(response.status(), `passaggio a ${target}`).toBe(200);
}

/**
 * Simula un GLB non coerente con il collider (ad esempio una copia vecchia nella cache del browser):
 * le richieste del modello di `holdId` ricevono i byte del modello di `otherHoldId`, mentre il collider resta quello vero.
 */
export async function serveModelOfOtherHold(page: Page, holdId: string, otherHoldId: string): Promise<void> {
  await page.route(`**/api/holds/${holdId}/model`, async (route) => {
    const other = await page.request.get(`/api/holds/${otherHoldId}/model`);
    expect(other.ok(), `modello sostitutivo ${otherHoldId}`).toBe(true);
    await route.fulfill({ status: 200, contentType: 'model/gltf-binary', body: await other.body() });
  });
}
