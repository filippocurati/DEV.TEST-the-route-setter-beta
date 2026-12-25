import { expect, test, type APIRequestContext } from '@playwright/test';
import { BASE_SET_ID, BASE_SET_NAME, holdName } from './support/holdSets';
import { fileSystem } from './support/nodeFs';
import {
  addHoldFromCatalog, attachedHold, createRouteApi, createZoneApi, editorUrl, putRevisionContentApi, sceneState, screenshot, setRevisionStatusApi,
  uniqueName, waitEditorReady,
} from './support/routeFixtures';
import { appFile, createTemporarySet, deleteTemporarySets, uploadHoldViaApi, waitForCollidersReady } from './support/setFixtures';

test.afterEach(({ request }) => deleteTemporarySets(request));

test('la nuova via chiede il set: quelli vuoti non si scelgono e la scelta e obbligatoria', async ({ page, request }) => {
  const zone = await createZoneApi(request, uniqueName('Zona Set'));
  const empty = await createTemporarySet(request, 'vuoto', '#CC3366');
  const usable = await createTemporarySet(request, 'pieno', '#3366CC');
  await uploadHoldViaApi(request, usable.id, hold2Glb(), { type: 'tacca', anchoring: 'bullone', name: 'presa-blu' });

  await page.goto(`/#/nuova-via/${zone.id}`);
  const form = page.locator('[data-new-route-form]');
  await expect(form.locator('input[name="holdSet"]:checked')).toHaveCount(0);
  await expect(form.getByRole('radio', { name: empty.name })).toBeDisabled();
  await form.getByLabel('Nome della via').fill('Senza set');
  await form.getByRole('button', { name: 'Crea la via e inizia a tracciare' }).click();
  await expect(form.locator('[data-form-error]')).toHaveText('Scegli il set di prese con cui tracciare la via.');
  await screenshot(page, 'nuova-via-set');
  const routes = await (await request.get(`/api/zones/${zone.id}/routes`)).json() as unknown[];
  expect(routes).toEqual([]);
});

test('vie con set diversi nella stessa zona: ogni Hold1 e la presa del proprio set e i set usati non si eliminano', async ({ page, request }) => {
  test.setTimeout(240_000);
  const zone = await createZoneApi(request, uniqueName('Zona Due Set'));
  const blue = await createTemporarySet(request, 'blu', '#3366CC');
  await uploadHoldViaApi(request, blue.id, hold2Glb(), { type: 'tacca', anchoring: 'bullone', name: 'presa-blu' });
  await waitForCollidersReady(request, blue.id);
  const other = await createRouteApi(request, zone.id, uniqueName('Via Base'), '', BASE_SET_ID);
  await putRevisionContentApi(request, other.id, 1, [attachedHold('Hold1')]);
  await setRevisionStatusApi(request, other.id, 1, 'Completata');
  const current = await createRouteApi(request, zone.id, uniqueName('Via Blu'), '', blue.id);
  await putRevisionContentApi(request, current.id, 1, [attachedHold('Hold1')]);

  try {
    const models = new Set<string>();
    page.on('request', (sent) => {
      const path = new URL(sent.url()).pathname;
      if (/\/holds/.test(path)) models.add(path);
    });
    await page.goto(`/#/zone/${zone.id}`);
    await expect(page.locator(`[data-route-id="${other.id}"] [data-route-set]`)).toHaveText(BASE_SET_NAME);
    await expect(page.locator(`[data-route-id="${current.id}"] [data-route-set]`)).toHaveText(blue.name);
    await page.locator(`[data-open-route="${current.id}"]`).click();
    await waitEditorReady(page);
    await expect(page.locator('[data-route-set]')).toHaveText(blue.name);
    const state = await sceneState(page);
    expect(state.holdInstanceIds).toEqual(['Hold1']);
    expect(state.ghostSkipped).toEqual([]);
    expect(state.ghostConflicts).toEqual([
      { holdId: 'Hold1', ghostRouteId: other.id, ghostRouteName: other.name, ghostHoldId: 'Hold1' },
    ]);
    expect(models).toContain(`/api/hold-sets/${blue.id}/holds/Hold1/model`);
    expect(models).toContain(`/api/hold-sets/${BASE_SET_ID}/holds/Hold1/model`);
    expect([...models].filter((path) => path.startsWith('/api/holds'))).toEqual([]);

    await page.getByRole('button', { name: 'Completa la via' }).click();
    await expect(page.locator('[data-route-notice]')).toHaveAttribute('data-notice-key', 'complete-blocked', { timeout: 60_000 });
    await expect(page.locator('[data-route-notice] li'))
      .toHaveText([`presa-blu: compenetra ${holdName('Hold1')} della via "${other.name}".`], { timeout: 60_000 });
    await screenshot(page, 'editor-due-set');

    // Il magazzino spiega perche il set in uso non si elimina.
    expect((await request.delete(`/api/hold-sets/${blue.id}/holds/Hold1`)).status()).toBe(409);
    await page.goto(`/#/anagrafica/${blue.id}`);
    await page.locator('[data-delete-set]').click();
    await page.locator('dialog[data-confirm-dialog] [data-confirm-accept]').click();
    await expect(page.locator('[data-page-notice]')).toHaveText(`Il set e usato dalla via "${current.name}": non puo essere eliminato.`);
  } finally {
    for (const id of [current.id, other.id]) await request.delete(`/api/routes/${id}`);
  }
});

test('le prese di una via completata spariscono dalle altre vie e sono evidenziate nel magazzino', async ({ page, request }) => {
  test.setTimeout(240_000);
  const { set, zone, routes, dispose } = await createSharedSetRoutes(request);
  const [placed, open, current] = routes;
  try {
    await putRevisionContentApi(request, placed.id, 1, [attachedHold('Hold1')]);
    await setRevisionStatusApi(request, placed.id, 1, 'Completata');
    await putRevisionContentApi(request, open.id, 1, [attachedHold('Hold2')]);

    // Magazzino: disponibili sul totale, prese usate evidenziate e dettagli comunque apribili.
    await page.goto('/#/anagrafica');
    const section = page.locator(`[data-set-id="${set.id}"]`);
    await expect(section.locator('[data-set-hold-count]')).toHaveText('2 di 3 disponibili');
    await section.scrollIntoViewIfNeeded();
    const usedCard = section.locator('[data-carousel-hold="Hold1"]');
    await expect(usedCard).toHaveAttribute('data-hold-used', 'true');
    await expect(usedCard.locator('[data-hold-availability]')).toHaveText(`In uso: ${placed.name}`);
    // Una via in lavorazione non rende usata la presa.
    await expect(section.locator('[data-carousel-hold="Hold2"]')).toHaveAttribute('data-hold-used', 'false');
    await screenshot(page, 'magazzino-prese-usate');
    await usedCard.click();
    await expect(page.locator('dialog [data-details-availability]')).toHaveText(`In uso: ${placed.name} (${zone.name})`);
    await expect(page.locator('[data-details-canvas]')).toBeVisible({ timeout: 60_000 });
    await screenshot(page, 'dettagli-presa-usata');

    await page.goto(`/#/anagrafica/${set.id}`);
    await expect(page.locator('[data-set-meta]')).toContainText('2 di 3 disponibili');
    const usedTile = page.locator('.hold-tile[data-hold-id="Hold1"]');
    await expect(usedTile).toHaveAttribute('data-hold-used', 'true');
    await expect(page.locator('.hold-tile[data-hold-id="Hold3"] [data-hold-availability]')).toHaveText('Disponibile');
    await screenshot(page, 'dettaglio-set-prese-usate');
    await usedTile.locator('[data-details]').click();
    await expect(page.locator('dialog [data-details-availability]')).toHaveText(`In uso: ${placed.name} (${zone.name})`);

    // Tracciatura: la presa usata non compare, quella di una via in lavorazione avvisa senza bloccare.
    await page.goto(editorUrl(current.id));
    await waitEditorReady(page);
    await expect(page.locator('[data-catalog-list] [data-hold-id="Hold1"]')).toHaveCount(0);
    await expect(page.locator('[data-catalog-count]')).toHaveText('2');
    await expect(page.locator('[data-catalog-hidden-holds]')).toHaveText('1 presa non mostrata: e gia usata in altre vie.');
    const warning = page.locator('[data-shared-hold-notice]');
    await addHoldFromCatalog(page, 'Hold2', 'presa-2');
    await expect(warning).toHaveAttribute('data-kind', 'warning');
    await expect(warning.locator('li')).toHaveText([`Via "${open.name}", zona "${zone.name}" (in corso)`]);
    await screenshot(page, 'editor-presa-condivisa');
    await page.keyboard.press('Escape');
    await expect(warning).toBeHidden();
    await addHoldFromCatalog(page, 'Hold3', 'presa-3');
    await expect(warning).toBeHidden();
  } finally {
    await dispose();
  }
});

test('una presa usata nel frattempo da un\'altra via blocca il completamento con il suo nome', async ({ page, request }) => {
  test.setTimeout(240_000);
  const { routes, dispose } = await createSharedSetRoutes(request);
  const [other, , current] = routes;
  try {
    await putRevisionContentApi(request, other.id, 1, [attachedHold('Hold1')]);
    await putRevisionContentApi(request, current.id, 1, [attachedHold('Hold1', [1, 1.5, 0.6])]);
    await page.goto(editorUrl(current.id));
    await waitEditorReady(page);
    await expect(page.locator('[data-route-notice]')).toBeHidden();

    await setRevisionStatusApi(request, other.id, 1, 'Completata');
    await page.getByRole('button', { name: 'Completa la via' }).click();
    const notice = page.locator('[data-route-notice]');
    await expect(notice).toHaveAttribute('data-notice-key', 'complete-blocked', { timeout: 60_000 });
    await expect(notice.locator('li').first()).toHaveText(`presa-1: gia usata nella via "${other.name}" (completata).`);
    await expect(page.locator('[data-revision-status]')).toHaveText('In corso');

    // Riaprendo la via l'avviso e immediato.
    await page.reload();
    await waitEditorReady(page);
    await expect(notice).toHaveAttribute('data-notice-key', 'holds-used');
  } finally {
    await dispose();
  }
});

/** Set di tre prese con tre vie vuote nella stessa zona e la loro pulizia. */
async function createSharedSetRoutes(request: APIRequestContext) {
  const set = await createTemporarySet(request, 'condiviso', '#3366CC');
  for (const number of [1, 2, 3]) {
    await uploadHoldViaApi(request, set.id, hold2Glb(), { type: 'tacca', anchoring: 'bullone', name: `presa-${number}`, preview: true });
  }
  await waitForCollidersReady(request, set.id);
  const zone = await createZoneApi(request, uniqueName('Zona Condivisa'));
  const routes: Array<Awaited<ReturnType<typeof createRouteApi>>> = [];
  for (const name of ['Via Uno', 'Via Due', 'Via Tre']) routes.push(await createRouteApi(request, zone.id, uniqueName(name), '', set.id));
  /** Elimina le vie: altrimenti il set resterebbe in uso. */
  const dispose = async (): Promise<void> => {
    for (const route of routes) await request.delete(`/api/routes/${route.id}`);
  };
  return { set, zone, routes, dispose };
}

/** GLB reale di Hold2, caricato in un altro set dove prende il numero 1. */
function hold2Glb() {
  return { name: 'presa-blu.glb', mimeType: 'model/gltf-binary', buffer: fileSystem.readFileSync(appFile('holds/Hold2/hold2.glb')) } as never;
}
