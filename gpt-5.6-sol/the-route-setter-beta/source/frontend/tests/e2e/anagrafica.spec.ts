import { expect, test, type Page } from '@playwright/test';
import { BASE_SET_ID, BASE_SET_NAME, holdName } from './support/holdSets';
import {
  addHoldFromCatalog,
  attachSelectedAtCenter,
  createRouteApi,
  createZoneApi,
  editorUrl,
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
  await screenshot(page, '01-home');
  await page.getByRole('link', { name: 'Tracciatura' }).click();
  await expect(page.getByRole('heading', { name: 'Tracciatura' })).toBeVisible();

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
  await form.getByRole('radio', { name: BASE_SET_NAME }).check();
  await form.getByLabel('Nome della via').fill(routeName);
  await form.getByLabel('Numero catena').fill(' 12A ');
  await form.getByLabel('Descrizione della via').fill('Sequenza di prese grandi sul diedro.');
  await screenshot(page, '04-nuova-via');
  await form.getByRole('button', { name: 'Crea la via e inizia a tracciare' }).click();

  await waitEditorReady(page);
  await expect(page.locator('[data-route-name]')).toHaveText(routeName);
  await expect(page.locator('[data-route-chain]')).toHaveText('Catena 12A');
  await expect(page.locator('[data-route-set]')).toHaveText(BASE_SET_NAME);
  await expect(page.locator('[data-route-panel-set]')).toHaveText(BASE_SET_NAME);
  await expect(page.locator('[data-catalog-list] h3')).toHaveText([holdName('Hold1'), holdName('Hold2')]);
  await expect(page.locator('[data-revision-status]')).toHaveText('In corso');
  await expect(page.locator('[data-save-state]')).toHaveText('Tutto salvato');
  const routeId = /#\/vie\/([a-f\d]{32})\/revisioni\/1$/.exec(page.url())![1];

  // Nessuna chiamata REST di salvataggio durante targeting e pointermove (C3): si salva solo su comando.
  const routeRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/routes') || path.startsWith('/api/zones')) routeRequests.push(`${request.method()} ${path}`);
  });
  await addHoldFromCatalog(page, 'Hold1', holdName('Hold1'));
  await attachSelectedAtCenter(page, 'Hold1');
  await addHoldFromCatalog(page, 'Hold2', holdName('Hold2'));
  await expect(page.locator('[data-save-state]')).toHaveText('Modifiche non salvate');
  expect(routeRequests).toEqual([]);
  await screenshot(page, '05-editor');

  await page.getByRole('button', { name: 'Salva struttura via' }).click();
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
  await expect(routeCard.locator(`[data-route-set="${BASE_SET_ID}"]`)).toHaveText(BASE_SET_NAME);
  await expectImageLoaded(page, `[data-route-id="${routeId}"] img`);
  expect(await routeCard.locator('img').getAttribute('src')).toMatch(new RegExp(`^/api/routes/${routeId}/revisions/1/preview\\?v=`));
  // Via in corso con una sola revisione: nessuna nuova revisione ne revisioni precedenti.
  await expect(routeCard.locator('[data-new-revision]')).toBeDisabled();
  await expect(routeCard.locator('[data-new-revision]')).toHaveAttribute('title', 'Una nuova revisione si crea solo da una via montata.');
  await expect(routeCard.locator('[data-list-revisions]')).toBeDisabled();
  await screenshot(page, '07-zona');

  await routeCard.locator('[data-open-route]').click();
  await waitEditorReady(page);
  expect(page.url()).toContain(`#/vie/${routeId}/revisioni/1`);
  await expect(page.locator('[data-save-state]')).toHaveText('Tutto salvato');
  expectClose(await comparableScene(page), saved);
  // Le prese ripristinate non sono piu disponibili nel catalogo.
  await expect(page.locator('[data-hold-id="Hold1"]')).toHaveCount(0);
  await expect(page.locator('[data-hold-id="Hold2"]')).toHaveCount(0);
  expect((await sceneState(page)).changeCount).toBe(0);

  // Pannello laterale dei dati della via: espanso all'apertura, comprimibile ed espandibile ma mai chiuso.
  const panel = page.locator('[data-route-panel]');
  const collapse = panel.locator('[data-route-panel-collapse]');
  await expect(page.getByRole('button', { name: 'Dati via', exact: true })).toHaveCount(0);
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('data-state', 'expanded');
  await expect(collapse).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByRole('button', { name: 'Completa la via' })).toBeVisible();
  const expandedWidth = (await panel.boundingBox())!.width;
  await collapse.click();
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('data-state', 'collapsed');
  await expect(collapse).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.locator('[data-route-panel-content]')).toBeHidden();
  expect((await panel.boundingBox())!.width).toBeLessThan(expandedWidth);
  await screenshot(page, '06-pannello-compresso');
  await panel.getByRole('button', { name: 'Espandi i dati della via' }).click();
  await expect(panel).toHaveAttribute('data-state', 'expanded');
  await expect(panel.locator('[data-route-panel-content]')).toBeVisible();

  // Nome obbligatorio, catena e descrizione si modificano dal pannello senza toccare la scena ne lo stato di salvataggio.
  const nameField = panel.getByLabel('Nome', { exact: true });
  await expect(nameField).toHaveValue(routeName);
  await expect(panel.getByLabel('Numero catena')).toHaveValue('12A');
  await expect(panel.getByLabel('Descrizione', { exact: true })).toHaveValue('Sequenza di prese grandi sul diedro.');
  const saveData = panel.getByRole('button', { name: 'Salva dati' });
  await expect(saveData).toBeDisabled();
  await nameField.fill('   ');
  await saveData.click();
  await expect(panel.locator('[data-route-form-error]')).toHaveText('Il nome della via e obbligatorio.');
  await expect(nameField).toHaveAttribute('aria-invalid', 'true');
  expect((await fetchRouteApi(page.request, routeId)).name).toBe(routeName);
  const renamed = `${routeName} bis`;
  await nameField.fill(renamed);
  await expect(panel.locator('[data-route-form-error]')).toHaveText('');
  await panel.getByLabel('Numero catena').fill('12B');
  await panel.getByLabel('Descrizione', { exact: true }).fill('Diedro con uscita in tetto.');
  await screenshot(page, '06-dati-via-editor');
  await saveData.click();
  await expect(page.locator('[data-route-name]')).toHaveText(renamed);
  await expect(saveData).toBeDisabled();
  await expect(page.locator('[data-route-chain]')).toHaveText('Catena 12B');
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Dati della via salvati.');
  await expect(page.locator('[data-save-state]')).toHaveText('Tutto salvato');
  const updated = await fetchRouteApi(page.request, routeId);
  expect([updated.name, updated.chainNumber, updated.description]).toEqual([renamed, '12B', 'Diedro con uscita in tetto.']);
  expect((await revisionHoldsApi(page.request, routeId, 1)).map((hold) => hold.holdId).sort()).toEqual(['Hold1', 'Hold2']);
});

test('ciclo degli stati dal pannello della via: completa, riapri, monta, nuova revisione, revisioni precedenti, smonta', async ({ page }) => {
  test.setTimeout(360_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const zone = await createZoneApi(page.request, uniqueName('Zona Placca'), 'Placca appoggiata');
  const route = await createRouteApi(page.request, zone.id, uniqueName('Via Ciclo'), 'Via per il ciclo degli stati');
  const panel = page.locator('[data-route-panel]');

  // L'indirizzo della via apre direttamente l'editor sulla revisione aperta.
  await page.goto(`/#/vie/${route.id}`);
  await waitEditorReady(page);
  expect(page.url()).toContain(`#/vie/${route.id}/revisioni/1`);
  await expect(page.getByRole('button', { name: 'Riapri' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Revisioni' })).toBeDisabled();
  await expect(panel.locator('[data-route-actions-note]')).toContainText('Completa la via');
  await expect(panel.locator('[data-mount]')).toHaveCount(0);

  // Completata dall'editor: si resta sulla revisione in sola lettura, con Riapri.
  await page.getByRole('button', { name: 'Completa la via' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 1 completata.', { timeout: 60_000 });
  await waitEditorReady(page);
  await expect(page.locator('[data-revision-status]')).toHaveText('Completata');
  expect((await sceneState(page)).readOnly).toBe(true);
  await expect(page.locator('[data-readonly-note]')).toContainText('Riapri');
  await expect(page.getByRole('button', { name: 'Salva struttura via' })).toBeHidden();
  await screenshot(page, '07-editor-completata');

  // Riapri: torna in corso e modificabile; poi si completa di nuovo.
  await page.getByRole('button', { name: 'Riapri' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 1 riaperta.', { timeout: 60_000 });
  await waitEditorReady(page);
  await expect(page.locator('[data-revision-status]')).toHaveText('In corso');
  expect((await sceneState(page)).readOnly).toBe(false);
  expect((await fetchRouteApi(page.request, route.id)).revisions[0].status).toBe('InCorso');
  await page.getByRole('button', { name: 'Completa la via' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 1 completata.', { timeout: 60_000 });
  await waitEditorReady(page);

  // Montaggio dal pannello della via.
  await expect(panel.locator('[data-delete-route]')).toBeEnabled();
  await panel.locator('[data-mount]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Monta' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 1 montata.', { timeout: 60_000 });
  await waitEditorReady(page);
  await expect(page.locator('[data-revision-status]')).toHaveText('Montata');
  await expect(panel.locator('[data-route-panel-status]')).toHaveAttribute('data-route-status', 'Montata');
  await expect(panel.locator('[data-delete-route]')).toBeDisabled();
  await expect(panel.locator('[data-unmount]')).toBeEnabled();

  // Una revisione montata e solo in lettura, senza catalogo, salvataggio ne Riapri.
  expect((await sceneState(page)).readOnly).toBe(true);
  await expect(page.locator('[data-save-state]')).toHaveText('Sola lettura');
  await expect(page.getByRole('heading', { name: 'Catalogo prese' })).toHaveCount(0);
  await expect(page.locator('.hold-card')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salva struttura via' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Completa la via' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Riapri' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Genera immagine' })).toBeEnabled();

  // Nuova revisione dalla scheda della via: copia della montata, aperta subito nell'editor; poi completata e montata al posto della prima.
  await page.getByRole('button', { name: 'Torna alla zona' }).click();
  const routeCard = page.locator(`[data-route-list] [data-route-id="${route.id}"]`);
  await expect(routeCard.locator('[data-list-revisions]')).toBeDisabled();
  await expect(routeCard.locator('[data-new-revision]')).toBeEnabled();
  await routeCard.getByRole('button', { name: `Nuova revisione della via ${route.name}` }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 2 creata dalla revisione montata.', { timeout: 60_000 });
  await waitEditorReady(page);
  expect(page.url()).toContain(`#/vie/${route.id}/revisioni/2`);
  await expect(page.locator('[data-revision-status]')).toHaveText('In corso');
  await expect(panel.locator('[data-delete-revision]')).toBeVisible();
  await addHoldFromCatalog(page, 'Hold1');
  await attachSelectedAtCenter(page, 'Hold1');
  await page.getByRole('button', { name: 'Completa la via' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 2 completata.', { timeout: 60_000 });
  await waitEditorReady(page);
  await panel.locator('[data-mount]').click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toContainText('La revisione 1 ora montata diventera storica');
  await confirm.getByRole('button', { name: 'Monta' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 2 montata.', { timeout: 60_000 });
  const mounted = await fetchRouteApi(page.request, route.id);
  expect(mounted.revisions.map((revision) => [revision.number, revision.status, revision.supersededBy]))
    .toEqual([[1, 'Smontata', 2], [2, 'Montata', null]]);

  // Lista revisioni dalla scheda della via: solo le precedenti, come anteprime; "Dettagli" ne mostra l'immagine.
  await page.getByRole('button', { name: 'Torna alla zona' }).click();
  await expect(routeCard.locator('[data-new-revision]')).toBeEnabled();
  await routeCard.locator('[data-list-revisions]').click();
  const previews = page.locator('[data-revision-previews]');
  await expect(previews).toBeVisible();
  await expect(previews.locator('[data-revision-preview]')).toHaveCount(1);
  const first = previews.locator('[data-revision-preview="1"]');
  await expect(first).toContainText('Revisione 1');
  await expect(first).toContainText('Storica');
  await expectImageLoaded(page, '[data-revision-preview="1"] img');
  await expect(previews.locator('a')).toHaveCount(0);
  await screenshot(page, '08-revisioni-precedenti');
  const normalWidth = (await previews.boundingBox())!.width;
  await first.getByRole('button', { name: 'Dettagli della revisione 1' }).click();
  await expect(previews).toHaveAttribute('data-expanded-revision', '1');
  await expect(previews.locator('.revision-preview-large img')).toBeVisible();
  // L'anteprima ingrandita resta intera: l'immagine sta tutta nel riquadro, senza parti tagliate.
  const frame = (await previews.locator('.revision-preview-large').boundingBox())!;
  const large = (await previews.locator('.revision-preview-large img').boundingBox())!;
  expect(large.y + large.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
  expect(large.x + large.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
  expect(await previews.locator('.revision-preview-large img').evaluate((image) => getComputedStyle(image).objectFit)).toBe('contain');
  expect((await previews.boundingBox())!.width).toBeGreaterThan(normalWidth);
  await screenshot(page, '08-revisione-ingrandita');
  await previews.getByRole('button', { name: 'Torna alle revisioni' }).click();
  await expect(previews).not.toHaveAttribute('data-expanded-revision');
  await expect(previews.locator('[data-revision-preview]')).toHaveCount(1);
  await previews.getByRole('button', { name: 'Chiudi' }).click();
  await expect(previews).toHaveCount(0);
  await expect(page.locator('[data-registry-view="zone"]')).toBeVisible();

  // Smontaggio dal pannello: la via diventa solo storico e nella zona passa nella sezione Storico.
  await routeCard.locator('[data-open-route]').click();
  await waitEditorReady(page);
  expect(page.url()).toContain(`#/vie/${route.id}/revisioni/2`);
  await panel.locator('[data-unmount]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Smonta' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Via smontata: resta solo come storico.', { timeout: 60_000 });
  await waitEditorReady(page);
  await expect(panel.locator('[data-route-panel-status]')).toHaveAttribute('data-route-status', 'Smontata');
  await expect(panel.locator('[data-create-revision]')).toHaveCount(0);
  await expect(panel.locator('[data-route-actions-note]')).toHaveText('Revisione smontata: resta solo come storico.');
  const detail = await fetchRouteApi(page.request, route.id);
  expect(detail.revisions.map((revision) => [revision.number, revision.status, revision.supersededBy]))
    .toEqual([[1, 'Smontata', 2], [2, 'Smontata', null]]);
  await page.goto(`/#/zone/${zone.id}`);
  await expect(page.locator(`[data-route-history] [data-route-id="${route.id}"]`)).toContainText('Storica');
  await expect(page.locator(`[data-route-list] [data-route-id="${route.id}"]`)).toHaveCount(0);
  await screenshot(page, '09-zona-storico');
});

test('eliminazioni ammesse e vietate dal pannello della via, modifica della zona dalla sua scheda', async ({ page }) => {
  test.setTimeout(240_000);
  const zone = await createZoneApi(page.request, uniqueName('Zona Eliminazioni'));
  const draft = await createRouteApi(page.request, zone.id, uniqueName('Via Bozza'));
  const mounted = await createRouteApi(page.request, zone.id, uniqueName('Via Montata'));
  await setRevisionStatusApi(page.request, mounted.id, 1, 'Completata');
  await setRevisionStatusApi(page.request, mounted.id, 1, 'Montata');
  const panel = page.locator('[data-route-panel]');

  // Zona con vie: eliminazione disabilitata sulla scheda della zona e rifiutata dal backend.
  await page.goto('/#/zone');
  await expect(page.locator(`[data-zone-id="${zone.id}"] [data-delete-zone]`)).toBeDisabled();
  await expect(page.locator(`[data-zone-id="${zone.id}"] [data-edit-zone]`)).toBeEnabled();
  const zoneDelete = await page.request.delete(`/api/zones/${zone.id}`);
  expect(zoneDelete.status()).toBe(409);
  expect((await zoneDelete.json()).message).toBe('La zona contiene vie: non puo essere eliminata.');

  // Via montata: resta nello storico, la revisione montata non si elimina.
  await page.goto(editorUrl(mounted.id, 1));
  await waitEditorReady(page);
  await expect(panel.locator('[data-delete-route]')).toBeDisabled();
  await expect(panel.locator('[data-delete-route]')).toHaveAttribute('title', /storico/);
  expect((await page.request.delete(`/api/routes/${mounted.id}`)).status()).toBe(409);
  await expect(panel.locator('[data-delete-revision]')).toHaveCount(0);

  // Revisione aperta successiva alla prima: impedisce lo smontaggio ed e eliminabile; la montata resta.
  await panel.locator('[data-create-revision]').click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 2 creata dalla revisione montata.', { timeout: 60_000 });
  await waitEditorReady(page);
  expect(page.url()).toContain(`#/vie/${mounted.id}/revisioni/2`);
  await page.goto(editorUrl(mounted.id, 1));
  await waitEditorReady(page);
  await expect(panel.locator('[data-unmount]')).toBeDisabled();
  await expect(panel.locator('[data-unmount]')).toHaveAttribute('title', /ancora aperta/);
  await expect(panel.locator('[data-create-revision]')).toBeDisabled();
  expect((await page.request.delete(`/api/routes/${mounted.id}/revisions/1`)).status()).toBe(409);
  await page.goto(editorUrl(mounted.id, 2));
  await waitEditorReady(page);
  await panel.locator('[data-delete-revision]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina revisione' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Revisione 2 eliminata.', { timeout: 60_000 });
  await waitEditorReady(page);
  expect(page.url()).toContain(`#/vie/${mounted.id}/revisioni/1`);
  await expect(page.locator('[data-revision-status]')).toHaveText('Montata');
  await expect(panel.locator('[data-unmount]')).toBeEnabled();
  expect((await fetchRouteApi(page.request, mounted.id)).revisions.map((revision) => revision.number)).toEqual([1]);

  // Un'azione resa obsoleta da un'altra sessione mostra il messaggio del server.
  const reopened = await page.request.post(`/api/routes/${mounted.id}/revisions`);
  expect(reopened.status()).toBe(201);
  await panel.locator('[data-unmount]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Smonta' }).click();
  const notice = page.locator('[data-route-notice]');
  await expect(notice).toHaveAttribute('data-notice-key', 'route-action-error');
  await expect(notice).toContainText('La via ha una revisione aperta: eliminarla prima di smontare la via.');

  // Via mai montata: eliminabile dal pannello, poi si torna alla zona.
  await page.goto(`/#/vie/${draft.id}`);
  await waitEditorReady(page);
  await panel.locator('[data-delete-route]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina via' }).click();
  await expect(page.locator('[data-registry-view="zone"]')).toBeVisible();
  await expect(page.locator('[data-registry-feedback]')).toHaveText(`Via "${draft.name}" eliminata.`);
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

  await expect(emptyCard.locator('[data-delete-zone]')).toBeEnabled();
  await emptyCard.locator('[data-delete-zone]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina zona' }).click();
  await expect(page.locator('[data-registry-feedback]')).toHaveText(`Zona "${renamedZone}" eliminata.`);
  await expect(emptyCard).toHaveCount(0);
  expect((await page.request.get(`/api/zones/${emptyZone.id}`)).status()).toBe(404);
});
