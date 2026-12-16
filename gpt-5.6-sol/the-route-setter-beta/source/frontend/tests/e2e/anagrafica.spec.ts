import { expect, test, type Page } from '@playwright/test';
import {
  addHoldFromCatalog,
  attachSelectedAtCenter,
  createRouteApi,
  createZoneApi,
  fetchRouteApi,
  revisionHoldsApi,
  samplePng,
  sceneState,
  screenshot,
  setRevisionStatusApi,
  uniqueName,
  waitEditorReady,
} from './support/routeFixtures';

const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(({ page }) => {
  expect(pageErrors.get(page), 'Nessuna eccezione JavaScript non gestita').toEqual([]);
});

/** Stato della scena confrontabile dopo un ripristino (esclusi i soli campi diagnostici dello spawn). */
async function comparableScene(page: Page) {
  const state = await sceneState(page);
  return {
    holdInstanceIds: [...state.holdInstanceIds].sort(),
    cameraPosition: state.cameraPosition,
    controlsTarget: state.controlsTarget,
    holds: Object.fromEntries(Object.entries(state.holdStates).map(([id, hold]) => [id, {
      physicalState: hold.physicalState,
      distanceFromWallCenter: hold.distanceFromWallCenter,
      localNormal: hold.localNormal,
      contactPoint: hold.contactPoint,
      attachmentNormal: hold.attachmentNormal,
      twistRadians: hold.twistRadians,
    }])),
  };
}

/** Confronto numerico con tolleranza float32 (le pose passano dai corpi Rapier). */
function expectClose(actual: unknown, expected: unknown, path = 'scena'): void {
  if (typeof expected === 'number') {
    expect(typeof actual, path).toBe('number');
    expect(Math.abs((actual as number) - expected), path).toBeLessThan(1e-5);
    return;
  }
  if (Array.isArray(expected)) {
    expect(Array.isArray(actual), path).toBe(true);
    expect((actual as unknown[]).length, path).toBe(expected.length);
    expected.forEach((value, index) => expectClose((actual as unknown[])[index], value, `${path}[${index}]`));
    return;
  }
  if (expected && typeof expected === 'object') {
    expect(Object.keys(actual as object).sort(), path).toEqual(Object.keys(expected).sort());
    for (const [key, value] of Object.entries(expected)) expectClose((actual as Record<string, unknown>)[key], value, `${path}.${key}`);
    return;
  }
  expect(actual, path).toEqual(expected);
}

/** Verifica che un'immagine della scheda sia stata caricata davvero. */
async function expectImageLoaded(page: Page, selector: string): Promise<void> {
  const image = page.locator(selector);
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth),
    { timeout: 30_000 }).toBeGreaterThan(0);
}

test('flusso completo: home, nuova zona con foto, nuova via, prese agganciate, salvataggio e riapertura identica', async ({ page }) => {
  test.setTimeout(360_000);
  const zoneName = uniqueName('Zona Strapiombo');
  const routeName = uniqueName('Via Diedro');
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Cosa vuoi fare?' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Traccia una nuova via' })).toBeVisible();
  await screenshot(page, '01-home');
  await page.getByRole('link', { name: 'Apri l\'anagrafica' }).click();
  await expect(page.getByRole('heading', { name: 'Anagrafica vie' })).toBeVisible();

  // Nuova zona con foto: anteprima locale prima dell'invio, poi scheda con la foto servita dal backend.
  await page.locator('[data-new-zone]').click();
  const dialog = page.getByRole('dialog', { name: 'Nuova zona' });
  await dialog.getByLabel('Nome', { exact: true }).fill(zoneName);
  await dialog.getByLabel('Descrizione', { exact: true }).fill('Strapiombo centrale con tetto e diedro, prese grandi.');
  await dialog.getByLabel(/^Foto/).setInputFiles(await samplePng(page));
  await expect(dialog.locator('[data-photo-preview] img')).toBeVisible();
  await screenshot(page, '02-nuova-zona');
  await dialog.getByRole('button', { name: 'Crea zona' }).click();
  await expect(dialog).toBeHidden();
  const zoneCard = page.locator('[data-zone-id]').filter({ hasText: zoneName });
  await expect(zoneCard).toContainText('0 vie');
  await expectImageLoaded(page, `[data-zone-id="${await zoneCard.getAttribute('data-zone-id')}"] img`);
  await screenshot(page, '03-zone');

  await zoneCard.click();
  await expect(page.getByRole('heading', { name: zoneName })).toBeVisible();
  await page.locator('[data-new-route]').click();
  const form = page.locator('[data-new-route-form]');
  // La zona di provenienza e gia selezionata.
  await expect(form.locator('select[name="zone"]')).toHaveValue(/^[a-f\d]{32}$/);
  await expect(form.locator('select[name="zone"] option:checked')).toHaveText(zoneName);
  await expect(form.locator('[data-new-zone-fields]')).toBeHidden();
  await form.getByLabel('Nome della via').fill(routeName);
  await form.getByLabel('Descrizione della via').fill('Sequenza di prese grandi sul diedro.');
  await screenshot(page, '04-nuova-via');
  await form.getByRole('button', { name: 'Crea la via e inizia a tracciare' }).click();

  await waitEditorReady(page);
  await expect(page.locator('[data-route-name]')).toHaveText(routeName);
  await expect(page.locator('[data-revision-status]')).toHaveText('In corso');
  await expect(page.locator('[data-save-state]')).toHaveText('Tutto salvato');
  const routeId = /#\/vie\/([a-f\d]{32})\/revisioni\/1$/.exec(page.url())![1];

  // Nessuna chiamata REST di salvataggio durante targeting e pointermove (C3): si salva solo su comando.
  const routeRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/routes') || path.startsWith('/api/zones')) routeRequests.push(`${request.method()} ${path}`);
  });
  await addHoldFromCatalog(page, 'Hold1');
  await attachSelectedAtCenter(page, 'Hold1');
  await addHoldFromCatalog(page, 'Hold2');
  await expect(page.locator('[data-save-state]')).toHaveText('Modifiche non salvate');
  expect(routeRequests).toEqual([]);
  await screenshot(page, '05-editor');

  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(page.locator('[data-save-state]')).toHaveText('Tutto salvato');
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Via salvata.', { timeout: 60_000 });
  expect(routeRequests.filter((entry) => entry.startsWith('PUT'))).toEqual([
    `PUT /api/routes/${routeId}/revisions/1`,
    `PUT /api/routes/${routeId}/revisions/1/preview`,
  ]);
  const saved = await comparableScene(page);
  expect(saved.holdInstanceIds).toEqual(['Hold1', 'Hold2']);
  expect(saved.holds.Hold1.physicalState).toBe('attached');
  expect(saved.holds.Hold2.physicalState).toBe('detached');
  const stored = await revisionHoldsApi(page.request, routeId, 1);
  expect(stored.map((hold) => hold.holdId).sort()).toEqual(['Hold1', 'Hold2']);

  // Uscita senza conferma (tutto salvato), poi riapertura dalla scheda della zona.
  await page.getByRole('button', { name: 'Torna alla via' }).click();
  await expect(page.getByRole('heading', { name: routeName })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => window.__ROUTE_SETTER_SCENE__)).toBeUndefined();
  await expect(page.locator('[data-scene-canvas]')).toHaveCount(0);
  await screenshot(page, '06-dettaglio-via');
  await page.getByRole('navigation', { name: 'Percorso' }).getByRole('link', { name: zoneName }).click();
  const routeCard = page.locator(`[data-route-id="${routeId}"]`);
  await expect(routeCard).toContainText(routeName);
  await expect(routeCard).toContainText('In corso');
  await expect(routeCard).toContainText('2 prese');
  await expectImageLoaded(page, `[data-route-id="${routeId}"] img`);
  expect(await routeCard.locator('img').getAttribute('src')).toMatch(new RegExp(`^/api/routes/${routeId}/revisions/1/preview\\?v=`));
  await screenshot(page, '07-zona');

  await routeCard.click();
  await page.locator('[data-revision="1"]').getByRole('link', { name: 'Apri l\'editor' }).click();
  await waitEditorReady(page);
  await expect(page.locator('[data-save-state]')).toHaveText('Tutto salvato');
  expectClose(await comparableScene(page), saved);
  // Le prese ripristinate non sono piu disponibili nel catalogo.
  await expect(page.locator('[data-hold-id="Hold1"]')).toHaveCount(0);
  await expect(page.locator('[data-hold-id="Hold2"]')).toHaveCount(0);
  expect((await sceneState(page)).changeCount).toBe(0);
});

test('ciclo degli stati con revisioni: completa, monta, sola lettura, nuova revisione, monta, storico, smonta', async ({ page }) => {
  test.setTimeout(360_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const zone = await createZoneApi(page.request, uniqueName('Zona Placca'), 'Placca appoggiata');
  const route = await createRouteApi(page.request, zone.id, uniqueName('Via Ciclo'), 'Via per il ciclo degli stati');

  // Completata dall'editor (salva, controlla, poi cambia stato) e montaggio dal dettaglio.
  await page.goto(`/#/vie/${route.id}`);
  await page.locator('[data-revision="1"]').getByRole('link', { name: 'Apri l\'editor' }).click();
  await waitEditorReady(page);
  await page.getByRole('button', { name: 'Completa la via' }).click();
  await expect(page.locator('[data-registry-view="route"]')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-registry-feedback]')).toHaveText('Revisione 1 completata.');
  await expect(page.locator('[data-revision="1"]')).toHaveAttribute('data-revision-status', 'Completata');
  await expect(page.locator('[data-delete-route]')).toBeEnabled();
  await page.locator('[data-revision="1"]').getByRole('button', { name: 'Monta' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Monta' }).click();
  await expect(page.locator('[data-revision="1"]')).toHaveAttribute('data-revision-status', 'Montata');
  await expect(page.locator('[data-route-status]')).toHaveAttribute('data-route-status', 'Montata');
  await expect(page.locator('[data-create-revision]')).toBeEnabled();
  await expect(page.locator('[data-delete-route]')).toBeDisabled();

  // Una revisione montata si apre solo in lettura, senza catalogo e senza salvataggio.
  await page.locator('[data-revision="1"]').getByRole('link', { name: 'Visualizza' }).click();
  await waitEditorReady(page);
  expect((await sceneState(page)).readOnly).toBe(true);
  await expect(page.locator('[data-revision-status]')).toHaveText('Montata');
  await expect(page.locator('[data-save-state]')).toHaveText('Sola lettura');
  await expect(page.getByRole('heading', { name: 'Catalogo prese' })).toHaveCount(0);
  await expect(page.locator('.hold-card')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salva', exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Completa la via' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Genera immagine' })).toBeEnabled();
  await page.getByRole('button', { name: 'Torna alla via' }).click();

  // Nuova revisione: copia della montata, modificabile; poi completata e montata.
  await page.locator('[data-create-revision]').click();
  await waitEditorReady(page);
  expect(page.url()).toContain(`#/vie/${route.id}/revisioni/2`);
  await expect(page.locator('[data-revision-status]')).toHaveText('In corso');
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 2 creata dalla revisione montata.');
  await addHoldFromCatalog(page, 'Hold1');
  await attachSelectedAtCenter(page, 'Hold1');
  await page.getByRole('button', { name: 'Completa la via' }).click();
  await expect(page.locator('[data-registry-feedback]')).toHaveText('Revisione 2 completata.', { timeout: 60_000 });
  await expect(page.locator('[data-route-status]')).toContainText('Revisione 2 completata');
  await page.locator('[data-revision="2"]').getByRole('button', { name: 'Monta' }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toContainText('La revisione 1 ora montata diventera smontata');
  await confirm.getByRole('button', { name: 'Monta' }).click();
  await expect(page.locator('[data-revision="2"]')).toHaveAttribute('data-revision-status', 'Montata');
  await expect(page.locator('[data-revision="1"]')).toHaveAttribute('data-revision-status', 'Smontata');
  await expect(page.locator('[data-revision="1"] [data-superseded-by]')).toHaveText('Sostituita in parete dalla revisione 2.');
  await expect(page.locator('[data-revision="2"] img')).toBeVisible();
  await screenshot(page, '08-revisioni');

  // La vecchia revisione resta consultabile nello storico, in sola lettura e con il suo contenuto.
  await page.locator('[data-revision="1"]').getByRole('link', { name: 'Visualizza' }).click();
  await waitEditorReady(page);
  expect((await sceneState(page)).readOnly).toBe(true);
  expect((await sceneState(page)).holdInstanceIds).toEqual([]);
  await expect(page.locator('[data-revision-status]')).toHaveText('Smontata');
  await expect(page.locator('[data-readonly-note]')).toContainText('storico');
  await page.getByRole('button', { name: 'Torna alla via' }).click();
  await page.locator('[data-revision="2"]').getByRole('link', { name: 'Visualizza' }).click();
  await waitEditorReady(page);
  expect((await sceneState(page)).holdInstanceIds).toEqual(['Hold1']);
  await expect(page.locator('[data-readonly-hold="Hold1"]')).toContainText('Agganciata');
  await page.getByRole('button', { name: 'Torna alla via' }).click();

  // Smontaggio: la via diventa solo storico, senza nuove revisioni, e nella zona passa nella sezione Storico.
  await page.locator('[data-revision="2"]').getByRole('button', { name: 'Smonta' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Smonta' }).click();
  await expect(page.locator('[data-route-status]')).toHaveAttribute('data-route-status', 'Smontata');
  await expect(page.locator('[data-create-revision]')).toBeDisabled();
  await expect(page.getByText('La via e smontata: resta solo come storico.')).toBeVisible();
  const detail = await fetchRouteApi(page.request, route.id);
  expect(detail.revisions.map((revision) => [revision.number, revision.status, revision.supersededBy]))
    .toEqual([[1, 'Smontata', 2], [2, 'Smontata', null]]);
  await page.goto(`/#/zone/${zone.id}`);
  await expect(page.locator(`[data-route-history] [data-route-id="${route.id}"]`)).toContainText('Smontata');
  await expect(page.locator(`[data-route-list] [data-route-id="${route.id}"]`)).toHaveCount(0);
  await screenshot(page, '09-zona-storico');
});

test('eliminazioni ammesse e vietate', async ({ page }) => {
  test.setTimeout(240_000);
  const zone = await createZoneApi(page.request, uniqueName('Zona Eliminazioni'));
  const draft = await createRouteApi(page.request, zone.id, uniqueName('Via Bozza'));
  const mounted = await createRouteApi(page.request, zone.id, uniqueName('Via Montata'));
  await setRevisionStatusApi(page.request, mounted.id, 1, 'Completata');
  await setRevisionStatusApi(page.request, mounted.id, 1, 'Montata');

  // Zona con vie: eliminazione disabilitata nella UI e rifiutata dal backend.
  await page.goto(`/#/zone/${zone.id}`);
  await expect(page.locator('[data-delete-zone]')).toBeDisabled();
  const zoneDelete = await page.request.delete(`/api/zones/${zone.id}`);
  expect(zoneDelete.status()).toBe(409);
  expect((await zoneDelete.json()).message).toBe('La zona contiene vie: non puo essere eliminata.');

  // Via montata: resta nello storico.
  await page.goto(`/#/vie/${mounted.id}`);
  await expect(page.locator('[data-delete-route]')).toBeDisabled();
  expect((await page.request.delete(`/api/routes/${mounted.id}`)).status()).toBe(409);
  await expect(page.locator('[data-revision="1"] [data-delete-revision]')).toHaveCount(0);

  // Revisione aperta successiva alla prima: eliminabile; la montata resta.
  await page.locator('[data-create-revision]').click();
  await waitEditorReady(page);
  await page.getByRole('button', { name: 'Torna alla via' }).click();
  await expect(page.locator('[data-revision="2"]')).toHaveAttribute('data-revision-status', 'InCorso');
  await expect(page.locator('[data-revision="2"] [data-delete-revision]')).toBeVisible();
  await expect(page.locator('[data-revision="1"] [data-unmount]')).toBeDisabled();
  // Un rifiuto del backend arriva all'utente con il suo messaggio italiano.
  expect((await page.request.delete(`/api/routes/${mounted.id}/revisions/1`)).status()).toBe(409);
  await page.locator('[data-revision="2"] [data-delete-revision]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina revisione' }).click();
  await expect(page.locator('[data-revision="2"]')).toHaveCount(0);
  await expect(page.locator('[data-revision="1"]')).toHaveAttribute('data-revision-status', 'Montata');
  await expect(page.locator('[data-revision="1"] [data-unmount]')).toBeEnabled();

  // Un'azione resa obsoleta da un'altra sessione mostra il messaggio del server.
  const reopened = await page.request.post(`/api/routes/${mounted.id}/revisions`);
  expect(reopened.status()).toBe(201);
  await page.locator('[data-revision="1"] [data-unmount]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Smonta' }).click();
  await expect(page.locator('[data-registry-feedback]')).toHaveText('La via ha una revisione aperta: eliminarla prima di smontare la via.');
  await expect(page.locator('[data-registry-feedback]')).toHaveAttribute('data-kind', 'error');

  // Via mai montata: eliminabile dal dettaglio; poi la zona vuota diventa eliminabile.
  await page.goto(`/#/vie/${draft.id}`);
  await page.locator('[data-delete-route]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina via' }).click();
  await expect(page.locator('[data-registry-view="zone"]')).toBeVisible();
  await expect(page.locator(`[data-route-id="${draft.id}"]`)).toHaveCount(0);
  expect((await page.request.get(`/api/routes/${draft.id}`)).status()).toBe(404);

  const emptyZone = await createZoneApi(page.request, uniqueName('Zona Vuota'));
  await page.goto(`/#/zone/${emptyZone.id}`);
  await expect(page.locator('[data-delete-zone]')).toBeEnabled();
  await page.locator('[data-delete-zone]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina zona' }).click();
  await expect(page.locator('[data-registry-view="zones"]')).toBeVisible();
  await expect(page.locator(`[data-zone-id="${emptyZone.id}"]`)).toHaveCount(0);
  expect((await page.request.get(`/api/zones/${emptyZone.id}`)).status()).toBe(404);
});
