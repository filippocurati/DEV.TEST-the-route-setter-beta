import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { FIXTURE_MODELS, fixtureGlb } from './support/glbFixtures';
import {
  addHoldThroughDialog, appFile, averageOpaqueColor, averageScreenshotColor, createTemporarySet, deleteTemporarySets,
  holdFiles, PNG_SIGNATURE, readHoldJson, setHolds, type HoldSetDto,
} from './support/setFixtures';

const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
});
test.afterEach(async ({ page, request }) => {
  await deleteTemporarySets(request);
  expect(pageErrors.get(page), 'Nessuna eccezione JavaScript nel dettaglio set').toEqual([]);
});

/** Scarica l'anteprima dal backend verificando tipo e firma PNG; restituisce i byte. */
async function fetchPreview(request: APIRequestContext, url: string): Promise<number[]> {
  const response = await request.get(url);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('image/png');
  const bytes = Array.from(new Uint8Array(await response.body()));
  expect(bytes.slice(0, 8)).toEqual(PNG_SIGNATURE);
  return bytes;
}

test('aggiunge prese con anagrafica obbligatoria e avviso non bloccante sul colore', async ({ page, request }) => {
  const set = await createTemporarySet(request, 'aggiunta', '#F2C200');
  await page.goto(`/#/anagrafica/${set.id}`);
  const detail = page.locator('[data-view="set-detail"]');
  await expect(detail.locator('[data-empty-state]')).toBeVisible();
  // Niente piu area di caricamento: un bottone verde "Aggiungi presa" a sinistra di "Modifica set".
  await expect(detail.locator('[data-upload-input], [data-upload-dropzone]')).toHaveCount(0);
  const add = detail.locator('[data-add-hold]');
  await expect(add).toHaveText('Aggiungi presa');
  await expect(add).toHaveClass(/button-success/);
  expect(await add.evaluate((button) => {
    const edit = document.querySelector('[data-edit-set]')!;
    return button.parentElement === edit.parentElement
      && (button.compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  })).toBe(true);

  const uploads: string[] = [];
  page.on('request', (sent) => {
    if (sent.method() === 'POST' && new URL(sent.url()).pathname === `/api/hold-sets/${set.id}/holds`) uploads.push(sent.url());
  });

  await add.click();
  const dialog = page.locator('dialog[data-add-hold-dialog]');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-add-hold-set]')).toContainText(set.name);
  await expect(dialog.locator('[data-add-hold-set-color]')).toHaveText('#F2C200');
  await expect(dialog.locator('[data-add-hold-color]')).toHaveAttribute('data-match', 'empty');
  await expect(dialog.locator('[data-add-hold-submit]')).toBeDisabled();
  await expect(dialog.locator('[data-add-hold-continue]')).toBeDisabled();

  // Un file non GLB viene scartato nel browser.
  await dialog.locator('[data-add-hold-file]').setInputFiles(appFile('holds/Hold1/PREV_hold1.png'));
  await expect(dialog.locator('[data-add-hold-error]')).toHaveText('File scartato: estensione non supportata: serve un file .glb.');
  await expect(dialog.locator('[data-add-hold-submit]')).toBeDisabled();

  // Presa gialla in un set giallo: colore in linea, misure e nome proposti dal file.
  await dialog.locator('[data-add-hold-file]').setInputFiles(fixtureGlb('yellow') as never);
  const colorCheck = dialog.locator('[data-add-hold-color]');
  await expect(colorCheck).toHaveAttribute('data-match', 'in-line', { timeout: 60_000 });
  await expect(dialog.locator('[data-add-hold-detected-color]')).toHaveText(FIXTURE_MODELS.yellow.color);
  await expect(dialog.locator('[data-add-hold-color-verdict]')).toHaveText('In linea con il colore del set.');
  await expect(dialog.locator('[data-add-hold-error]')).toHaveText('');
  await expect(dialog.locator('[data-add-hold-name]')).toHaveValue('presa-gialla');
  await expect(dialog.locator('[data-add-hold-size]')).toHaveText('Ingombro: 120 mm × 80,0 mm × 40,0 mm (L × A × P)');
  await expect(dialog.locator('[data-add-hold-preview]')).toBeVisible();

  // Tipologia e ancoraggio obbligatori: nessun caricamento finche mancano.
  await dialog.locator('[data-add-hold-continue]').click();
  await expect(dialog.locator('[data-add-hold-error]')).toHaveText('Scegli la tipologia della presa.');
  await expect(dialog.locator('[data-add-hold-type]')).toHaveAttribute('aria-invalid', 'true');
  await dialog.locator('[data-add-hold-type]').selectOption('tacca');
  await dialog.locator('[data-add-hold-continue]').click();
  await expect(dialog.locator('[data-add-hold-error]')).toHaveText('Scegli il sistema di ancoraggio della presa.');
  expect(uploads).toEqual([]);

  // "Aggiungi e continua": nessun avviso (colore in linea), il dialog resta aperto per la presa successiva.
  await dialog.locator('[data-add-hold-anchoring]').selectOption('viti');
  await dialog.locator('[data-add-hold-continue]').click();
  await expect(dialog.locator('[data-add-hold-count]')).toHaveText('1 presa aggiunta', { timeout: 60_000 });
  await expect(page.locator('dialog[data-confirm-dialog]')).toHaveCount(0);
  await expect(dialog.locator('[data-add-hold-status]')).toHaveText('Presa «presa-gialla» aggiunta. Scegli il file della presa successiva.');
  await expect(colorCheck).toHaveAttribute('data-match', 'empty');
  await expect(dialog.locator('[data-add-hold-type]')).toHaveValue('');
  await expect(dialog.locator('[data-add-hold-anchoring]')).toHaveValue('viti');
  expect(uploads).toHaveLength(1);
  await expect(detail.locator('[data-hold-grid] [data-hold-id="Hold1"]')).toBeVisible();

  // Presa rossa in un set giallo: colore diverso, avviso prima del caricamento.
  await dialog.locator('[data-add-hold-file]').setInputFiles(fixtureGlb('red') as never);
  await expect(colorCheck).toHaveAttribute('data-match', 'different', { timeout: 60_000 });
  await expect(dialog.locator('[data-add-hold-detected-color]')).toHaveText(FIXTURE_MODELS.red.color);
  await dialog.locator('[data-add-hold-name]').fill('Presa rossa');
  await dialog.locator('[data-add-hold-type]').selectOption('maniglione');
  await dialog.locator('[data-add-hold-anchoring]').selectOption('bullone');
  await dialog.locator('[data-add-hold-submit]').click();
  const warning = page.locator('dialog[data-confirm-dialog]');
  await expect(warning).toBeVisible();
  await expect(warning).toHaveClass(/app-dialog--warning/);
  await expect(warning).toContainText('Colore diverso dal set');
  await expect(warning).toContainText('Il colore rilevato della presa (#C81E1E) si discosta dal colore del set (#F2C200). Vuoi aggiungerla comunque?');
  // "Annulla" non carica nulla e lascia il dialog com'era.
  await warning.locator('[data-confirm-cancel]').click();
  await expect(warning).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-add-hold-name]')).toHaveValue('Presa rossa');
  expect(uploads).toHaveLength(1);
  // "Aggiungi comunque" carica e chiude il dialog.
  await dialog.locator('[data-add-hold-submit]').click();
  await warning.locator('[data-confirm-accept]').click();
  await expect(dialog).toHaveCount(0, { timeout: 60_000 });
  expect(uploads).toHaveLength(2);
  await expect(detail.locator('[data-page-notice]')).toHaveText('2 prese aggiunte al set.');

  // Griglia: nome, tipologia, ancoraggio e collider che arriva a pronto.
  const tiles = detail.locator('[data-hold-grid] [data-hold-id]');
  await expect(tiles).toHaveCount(2);
  await expect(tiles.locator('h3')).toHaveText(['presa-gialla', 'Presa rossa']);
  await expect(tiles.locator('[data-hold-type]')).toHaveText(['Tacca (crimp)', 'Maniglione (jug)']);
  await expect(tiles.locator('[data-hold-anchoring]')).toHaveText(['Viti', 'Bullone']);
  for (const id of ['Hold1', 'Hold2']) {
    await expect(detail.locator(`[data-hold-id="${id}"] [data-collider-state]`)).toHaveAttribute('data-state', 'ready', { timeout: 120_000 });
  }
  await expect(detail.locator('[data-set-meta] .meta-pill')).toHaveText(['2 di 2 disponibili', 'Colore #F2C200']);

  // Manifest e hold.json su disco riflettono anagrafica e colore rilevato; anteprime PNG salvate.
  const holds = await setHolds(request, set.id);
  expect(holds.map(hold => [hold.id, hold.name, hold.type, hold.anchoring, hold.color, hold.colliderStatus])).toEqual([
    ['Hold1', 'presa-gialla', 'tacca', 'viti', '#F0C010', 'Ready'],
    ['Hold2', 'Presa rossa', 'maniglione', 'bullone', '#C81E1E', 'Ready'],
  ]);
  expect(readHoldJson(set.id, 'Hold1')).toEqual({ name: 'presa-gialla', type: 'tacca', anchoring: 'viti', color: '#F0C010' });
  expect(readHoldJson(set.id, 'Hold2')).toEqual({ name: 'Presa rossa', type: 'maniglione', anchoring: 'bullone', color: '#C81E1E' });
  expect(holdFiles(set.id, 'Hold2')).toEqual(['PREV_presa-rossa.png', 'collider.json', 'hold.json', 'presa-rossa.glb']);
  for (const hold of holds) {
    expect(hold.previewUrl).toBe(`/api/hold-sets/${set.id}/holds/${hold.id}/preview`);
    await fetchPreview(request, hold.previewUrl!);
  }
  // La miniatura conserva il colore della presa: la rossa resta rossa nel set giallo.
  const [red, green, blue] = await averageOpaqueColor(page, '[data-hold-id="Hold2"] img[data-hold-preview]');
  expect(red).toBeGreaterThan(green + 40);
  expect(red).toBeGreaterThan(blue + 40);

  // Eliminazione con conferma: sparisce da griglia, contatore, disco e backend.
  await detail.locator('[data-hold-id="Hold1"] [data-delete-hold]').click();
  const confirm = page.locator('dialog[data-confirm-dialog]');
  await expect(confirm).toContainText('La presa "presa-gialla" verrà rimossa dal set');
  await confirm.locator('[data-confirm-accept]').click();
  await expect(detail.locator('[data-hold-id="Hold1"]')).toHaveCount(0);
  await expect(tiles).toHaveCount(1);
  await expect(detail.locator('[data-page-notice]')).toHaveText('Presa "presa-gialla" eliminata.');
  await expect(detail.locator('[data-set-meta] .meta-pill').first()).toHaveText('1 di 1 disponibile');
  expect((await setHolds(request, set.id)).map(hold => hold.id)).toEqual(['Hold2']);
  expect((await request.get(`/api/hold-sets/${set.id}/holds/Hold1/preview`)).status()).toBe(404);
  expect(holdFiles(set.id, 'Hold1')).toEqual([]);
  expect(((await (await request.get(`/api/hold-sets/${set.id}`)).json()) as HoldSetDto).holdCount).toBe(1);
});

test('un numero di presa riusato non mostra la miniatura della presa eliminata', async ({ page, request }) => {
  const set = await createTemporarySet(request, 'riuso', '#2D6FD6');
  await addHoldThroughDialog(page, set.id, fixtureGlb('red'), { type: 'volume', anchoring: 'viti' });
  const image = '[data-hold-id="Hold1"] img[data-hold-preview]';
  const [red, , redBlue] = await averageOpaqueColor(page, image);
  expect(red).toBeGreaterThan(redBlue + 40);

  await page.locator('[data-hold-id="Hold1"] [data-delete-hold]').click();
  await page.locator('dialog[data-confirm-dialog] [data-confirm-accept]').click();
  await expect(page.locator('[data-hold-id="Hold1"]')).toHaveCount(0);
  // Il backend riassegna Hold1 alla nuova presa: stesso URL di anteprima, contenuto diverso.
  await addHoldThroughDialog(page, set.id, fixtureGlb('blue'), { type: 'volume', anchoring: 'viti' });
  await expect(page.locator('[data-hold-id="Hold1"] h3')).toHaveText('presa-blu');
  const [newRed, , newBlue] = await averageOpaqueColor(page, image);
  expect(newBlue).toBeGreaterThan(newRed + 40);

  // Anche il carosello dell'anagrafica, nello stesso documento, mostra la miniatura nuova.
  await page.locator('.breadcrumbs').getByRole('link', { name: 'Magazzino prese' }).click();
  await page.locator('[data-set-search]').fill(set.name);
  const card = page.locator(`[data-set-id="${set.id}"] [data-carousel-hold="Hold1"] img`);
  await expect(card).toBeVisible();
  const [carouselRed, , carouselBlue] = await averageOpaqueColor(page, `[data-set-id="${set.id}"] [data-carousel-hold="Hold1"] img`);
  expect(carouselBlue).toBeGreaterThan(carouselRed + 40);
});

test('il cambio colore del set non modifica anteprime né materiali delle prese', async ({ page, request }) => {
  const set = await createTemporarySet(request, 'colore', '#D62D2D');
  await addHoldThroughDialog(page, set.id, fixtureGlb('red'), { type: 'maniglione', anchoring: 'viti' });
  await addHoldThroughDialog(page, set.id, fixtureGlb('blue'), { type: 'svaso', anchoring: 'viti' });
  const detail = page.locator('[data-view="set-detail"]');
  const holds = await setHolds(request, set.id);
  const before = await Promise.all(holds.map(hold => fetchPreview(request, hold.previewUrl!)));
  const sources = await detail.locator('img[data-hold-preview]').evaluateAll(images => images.map(image => image.getAttribute('src')));
  const [blueRed, , blueBlue] = await averageOpaqueColor(page, '[data-hold-id="Hold2"] img[data-hold-preview]');
  expect(blueBlue).toBeGreaterThan(blueRed + 40);

  const writes: string[] = [];
  page.on('request', (sent) => { if (sent.method() !== 'GET') writes.push(`${sent.method()} ${new URL(sent.url()).pathname}`); });
  await detail.locator('[data-edit-set]').click();
  const form = page.locator('dialog[data-set-form-dialog]');
  await expect(form.locator('[data-set-form-hint]'))
    .toHaveText('Il colore è indicativo: cambiarlo non modifica le prese già presenti nel set (2 prese).');
  await form.locator('[data-set-color]').fill('#2d6fd6');
  await form.locator('[data-set-form-submit]').click();
  await expect(form).toHaveCount(0);
  await expect(detail.locator('[data-page-notice]')).toHaveText('Set aggiornato.');
  await expect(detail.locator('[data-page-notice]')).toHaveAttribute('data-tone', 'success');
  await expect(detail.locator('[data-set-meta] .meta-pill')).toHaveText(['2 di 2 disponibili', 'Colore #2D6FD6']);
  await expect(detail.locator('#page-title [data-swatch-color]')).toHaveAttribute('data-swatch-color', '#2D6FD6');

  // Solo il set e stato aggiornato: nessuna anteprima riscritta, nessun colore di presa cambiato.
  expect(writes).toEqual([`PUT /api/hold-sets/${set.id}`]);
  const after = await Promise.all(holds.map(hold => fetchPreview(request, hold.previewUrl!)));
  expect(after).toEqual(before);
  expect(await detail.locator('img[data-hold-preview]').evaluateAll(images => images.map(image => image.getAttribute('src')))).toEqual(sources);
  expect((await setHolds(request, set.id)).map(hold => hold.color)).toEqual([FIXTURE_MODELS.red.color, FIXTURE_MODELS.blue.color]);
  const [red, green, blue] = await averageOpaqueColor(page, '[data-hold-id="Hold1"] img[data-hold-preview]');
  expect(red).toBeGreaterThan(green + 40);
  expect(red).toBeGreaterThan(blue + 40);

  // Il modello 3D della presa rossa resta rosso anche ora che il set e blu.
  await detail.locator('[data-hold-id="Hold1"] [data-details]').click();
  const dialog = page.locator('[data-details-dialog]');
  await expect(dialog.locator('[data-details-canvas]')).toBeVisible({ timeout: 60_000 });
  await expect(dialog.locator('[data-details-set]')).toHaveText(set.name);
  await dialog.getByText('Mostra misure').click();
  const [modelRed, modelGreen, modelBlue] = await averageScreenshotColor(page, dialog.locator('[data-details-viewport]'));
  expect(modelRed).toBeGreaterThan(modelGreen + 40);
  expect(modelRed).toBeGreaterThan(modelBlue + 40);
  await dialog.locator('[data-close-details]').click();
  await expect(dialog.locator('[data-details-canvas]')).toHaveCount(0);
});
