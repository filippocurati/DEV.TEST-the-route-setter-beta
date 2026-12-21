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

/** Verifica che un'immagine della scheda sia stata caricata davvero e che sia mostrata intera e centrata. */
async function expectImageLoaded(page: Page, selector: string): Promise<void> {
  const image = page.locator(selector);
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth),
    { timeout: 30_000 }).toBeGreaterThan(0);
  expect(await image.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.objectFit, style.objectPosition];
  })).toEqual(['contain', '50% 50%']);
}

test('flusso completo: home, nuova zona con foto, nuova via con catena, prese agganciate, salvataggio, riapertura identica e dati via dall\'editor', async ({ page }) => {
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

  await zoneCard.getByRole('link').click();
  await expect(page.getByRole('heading', { name: zoneName })).toBeVisible();
  // Nella pagina della zona solo il nome come titolo e le vie: niente foto, descrizione o comandi della zona.
  const zonePage = page.locator('[data-registry-view="zone"]');
  await expect(zonePage.getByText('Strapiombo centrale con tetto e diedro, prese grandi.')).toHaveCount(0);
  await expect(zonePage.locator('[data-edit-zone], [data-delete-zone]')).toHaveCount(0);
  await expect(zonePage.getByText('non puo essere eliminata')).toHaveCount(0);
  await expect(zonePage.locator('img')).toHaveCount(0);
  await page.locator('[data-new-route]').click();
  const form = page.locator('[data-new-route-form]');
  // La zona di provenienza e gia selezionata.
  await expect(form.locator('select[name="zone"]')).toHaveValue(/^[a-f\d]{32}$/);
  await expect(form.locator('select[name="zone"] option:checked')).toHaveText(zoneName);
  await expect(form.locator('[data-new-zone-fields]')).toBeHidden();
  await form.getByLabel('Nome della via').fill(routeName);
  await form.getByLabel('Numero catena').fill(' 12A ');
  await form.getByLabel('Descrizione della via').fill('Sequenza di prese grandi sul diedro.');
  await screenshot(page, '04-nuova-via');
  await form.getByRole('button', { name: 'Crea la via e inizia a tracciare' }).click();

  await waitEditorReady(page);
  await expect(page.locator('[data-route-name]')).toHaveText(routeName);
  await expect(page.locator('[data-route-chain]')).toHaveText('Catena 12A');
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

  // Uscita senza conferma (tutto salvato) verso la zona, poi riapertura diretta dalla scheda della via.
  await page.getByRole('button', { name: 'Torna alla zona' }).click();
  await expect(page.getByRole('heading', { name: zoneName })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => window.__ROUTE_SETTER_SCENE__)).toBeUndefined();
  await expect(page.locator('[data-scene-canvas]')).toHaveCount(0);
  const routeCard = page.locator(`[data-route-id="${routeId}"]`);
  await expect(routeCard).toContainText(routeName);
  await expect(routeCard.locator('[data-chain-number]')).toHaveText('Catena 12A');
  await expect(routeCard).toContainText('In corso');
  await expect(routeCard).toContainText('2 prese');
  await expectImageLoaded(page, `[data-route-id="${routeId}"] img`);
  expect(await routeCard.locator('img').getAttribute('src')).toMatch(new RegExp(`^/api/routes/${routeId}/revisions/1/preview\\?v=`));
  await screenshot(page, '07-zona');

  await routeCard.click();
  await waitEditorReady(page);
  expect(page.url()).toContain(`#/vie/${routeId}/revisioni/1`);
  await expect(page.locator('[data-save-state]')).toHaveText('Tutto salvato');
  expectClose(await comparableScene(page), saved);
  // Le prese ripristinate non sono piu disponibili nel catalogo.
  await expect(page.locator('[data-hold-id="Hold1"]')).toHaveCount(0);
  await expect(page.locator('[data-hold-id="Hold2"]')).toHaveCount(0);
  expect((await sceneState(page)).changeCount).toBe(0);

  // Nome, catena e descrizione si modificano dall'editor, senza toccare la scena ne lo stato di salvataggio.
  const renamed = `${routeName} bis`;
  await page.getByRole('button', { name: 'Dati via' }).click();
  const routeDialog = page.getByRole('dialog', { name: 'Dati della via' });
  await expect(routeDialog.getByLabel('Nome', { exact: true })).toHaveValue(routeName);
  await expect(routeDialog.getByLabel('Numero catena')).toHaveValue('12A');
  await expect(routeDialog.getByLabel('Descrizione', { exact: true })).toHaveValue('Sequenza di prese grandi sul diedro.');
  await routeDialog.getByLabel('Nome', { exact: true }).fill(renamed);
  await routeDialog.getByLabel('Numero catena').fill('12B');
  await routeDialog.getByLabel('Descrizione', { exact: true }).fill('Diedro con uscita in tetto.');
  await screenshot(page, '06-dati-via-editor');
  await routeDialog.getByRole('button', { name: 'Salva dati' }).click();
  await expect(routeDialog).toBeHidden();
  await expect(page.locator('[data-route-name]')).toHaveText(renamed);
  await expect(page.locator('[data-route-chain]')).toHaveText('Catena 12B');
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Dati della via salvati.');
  await expect(page.locator('[data-save-state]')).toHaveText('Tutto salvato');
  const updated = await fetchRouteApi(page.request, routeId);
  expect([updated.name, updated.chainNumber, updated.description]).toEqual([renamed, '12B', 'Diedro con uscita in tetto.']);
  expect((await revisionHoldsApi(page.request, routeId, 1)).map((hold) => hold.holdId).sort()).toEqual(['Hold1', 'Hold2']);
});

test('ciclo degli stati con revisioni: completa e riapri dall\'editor, monta, sola lettura, nuova revisione, monta, storico, smonta', async ({ page }) => {
  test.setTimeout(360_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const zone = await createZoneApi(page.request, uniqueName('Zona Placca'), 'Placca appoggiata');
  const route = await createRouteApi(page.request, zone.id, uniqueName('Via Ciclo'), 'Via per il ciclo degli stati');

  // Completata dall'editor (salva, controlla, poi cambia stato): si resta nell'editor in sola lettura.
  await page.goto(`/#/vie/${route.id}`);
  await page.locator('[data-revision="1"]').getByRole('link', { name: 'Apri l\'editor' }).click();
  await waitEditorReady(page);
  await expect(page.getByRole('button', { name: 'Riapri' })).toBeHidden();
  await page.getByRole('button', { name: 'Completa la via' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 1 completata.', { timeout: 60_000 });
  await waitEditorReady(page);
  await expect(page.locator('[data-revision-status]')).toHaveText('Completata');
  expect((await sceneState(page)).readOnly).toBe(true);
  await expect(page.locator('[data-readonly-note]')).toContainText('Riapri');
  await expect(page.getByRole('button', { name: 'Salva', exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Completa la via' })).toBeHidden();
  await screenshot(page, '07-editor-completata');

  // Riapri dall'editor: la revisione torna in corso e modificabile, poi si completa di nuovo.
  await page.getByRole('button', { name: 'Riapri' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 1 riaperta.', { timeout: 60_000 });
  await waitEditorReady(page);
  await expect(page.locator('[data-revision-status]')).toHaveText('In corso');
  expect((await sceneState(page)).readOnly).toBe(false);
  await expect(page.getByRole('button', { name: 'Riapri' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Salva', exact: true })).toBeVisible();
  expect((await fetchRouteApi(page.request, route.id)).revisions[0].status).toBe('InCorso');
  await page.getByRole('button', { name: 'Completa la via' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 1 completata.', { timeout: 60_000 });
  await expect(page.locator('[data-revision-status]')).toHaveText('Completata');

  // Montaggio dal dettaglio della via.
  await page.getByRole('button', { name: 'Revisioni' }).click();
  await expect(page.locator('[data-registry-view="route"]')).toBeVisible();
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
  await expect(page.getByRole('button', { name: 'Riapri' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Genera immagine' })).toBeEnabled();
  await page.getByRole('button', { name: 'Revisioni' }).click();

  // Nuova revisione: copia della montata, modificabile; poi completata e montata.
  await page.locator('[data-create-revision]').click();
  await waitEditorReady(page);
  expect(page.url()).toContain(`#/vie/${route.id}/revisioni/2`);
  await expect(page.locator('[data-revision-status]')).toHaveText('In corso');
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 2 creata dalla revisione montata.');
  await addHoldFromCatalog(page, 'Hold1');
  await attachSelectedAtCenter(page, 'Hold1');
  await page.getByRole('button', { name: 'Completa la via' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 2 completata.', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Revisioni' }).click();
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
  await page.getByRole('button', { name: 'Revisioni' }).click();
  await page.locator('[data-revision="2"]').getByRole('link', { name: 'Visualizza' }).click();
  await waitEditorReady(page);
  expect((await sceneState(page)).holdInstanceIds).toEqual(['Hold1']);
  await expect(page.locator('[data-readonly-hold="Hold1"]')).toContainText('Agganciata');
  await page.getByRole('button', { name: 'Revisioni' }).click();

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

test('eliminazioni ammesse e vietate, modifica della zona dalla sua scheda', async ({ page }) => {
  test.setTimeout(240_000);
  const zone = await createZoneApi(page.request, uniqueName('Zona Eliminazioni'));
  const draft = await createRouteApi(page.request, zone.id, uniqueName('Via Bozza'));
  const mounted = await createRouteApi(page.request, zone.id, uniqueName('Via Montata'));
  await setRevisionStatusApi(page.request, mounted.id, 1, 'Completata');
  await setRevisionStatusApi(page.request, mounted.id, 1, 'Montata');

  // Zona con vie: eliminazione disabilitata sulla scheda della zona e rifiutata dal backend.
  await page.goto('/#/zone');
  await expect(page.locator(`[data-zone-id="${zone.id}"] [data-delete-zone]`)).toBeDisabled();
  await expect(page.locator(`[data-zone-id="${zone.id}"] [data-edit-zone]`)).toBeEnabled();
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
  await page.getByRole('button', { name: 'Revisioni' }).click();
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

  // Modifica ed eliminazione dalla scheda nell'elenco delle zone.
  const emptyZone = await createZoneApi(page.request, uniqueName('Zona Vuota'), 'Descrizione iniziale');
  await page.goto('/#/zone');
  const emptyCard = page.locator(`[data-zone-id="${emptyZone.id}"]`);
  await emptyCard.locator('[data-edit-zone]').click();
  const editDialog = page.getByRole('dialog', { name: 'Modifica zona' });
  await expect(editDialog.getByLabel('Nome', { exact: true })).toHaveValue(emptyZone.name);
  const renamedZone = `${emptyZone.name} rinominata`;
  await editDialog.getByLabel('Nome', { exact: true }).fill(renamedZone);
  await editDialog.getByLabel('Descrizione', { exact: true }).fill('Descrizione aggiornata');
  await editDialog.getByRole('button', { name: 'Salva zona' }).click();
  await expect(editDialog).toBeHidden();
  await expect(page.locator('[data-registry-feedback]')).toHaveText('Zona aggiornata.');
  await expect(emptyCard).toContainText(renamedZone);
  await expect(emptyCard).toContainText('Descrizione aggiornata');
  await expect(page.locator('[data-registry-view="zones"]')).toBeVisible();

  await expect(emptyCard.locator('[data-delete-zone]')).toBeEnabled();
  await emptyCard.locator('[data-delete-zone]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina zona' }).click();
  await expect(page.locator('[data-registry-feedback]')).toHaveText(`Zona "${renamedZone}" eliminata.`);
  await expect(page.locator('[data-registry-view="zones"]')).toBeVisible();
  await expect(emptyCard).toHaveCount(0);
  expect((await page.request.get(`/api/zones/${emptyZone.id}`)).status()).toBe(404);
});
