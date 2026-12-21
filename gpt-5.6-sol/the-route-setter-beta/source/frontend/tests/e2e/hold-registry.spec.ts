import { expect, test, type Locator, type Page } from '@playwright/test';
import { FIXTURE_MODELS, fixtureGlb, glbBoundsMm } from './support/glbFixtures';
import { BASE_SET_ID, holdName } from './support/holdSets';
import {
  appFile, averageScreenshotColor, createTemporarySet, deleteTemporarySets, readHoldJson, setHolds, uploadHoldViaApi,
  waitForCollidersReady,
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
  expect(pageErrors.get(page), 'Nessuna eccezione JavaScript nell’anagrafica delle prese').toEqual([]);
});

/** Misura in millimetri mostrata dal pannello del modale. */
async function measure(dialog: Locator, axis: 'width' | 'height' | 'depth'): Promise<number> {
  return Number(await dialog.locator(`[data-measure-${axis}]`).getAttribute('data-value-mm'));
}

test('modifica nome, tipologia e ancoraggio di una presa conservando il colore rilevato', async ({ page, request }) => {
  const set = await createTemporarySet(request, 'modifica presa', '#F2C200');
  await uploadHoldViaApi(request, set.id, fixtureGlb('yellow'), {
    type: 'tacca', anchoring: 'viti', name: 'Presa da modificare', color: FIXTURE_MODELS.yellow.color, preview: true,
  });
  await page.goto(`/#/anagrafica/${set.id}`);
  const tile = page.locator('[data-view="set-detail"] [data-hold-id="Hold1"]');
  await expect(tile.locator('h3')).toHaveText('Presa da modificare');
  await expect(tile.locator('[data-hold-type]')).toHaveText('Tacca (crimp)');
  await expect(tile.locator('[data-hold-anchoring]')).toHaveText('Viti');

  const writes: string[] = [];
  page.on('request', (sent) => { if (sent.method() !== 'GET') writes.push(`${sent.method()} ${new URL(sent.url()).pathname}`); });

  // Il dialog parte dai valori correnti; "Annulla" non invia nulla.
  await tile.locator('[data-edit-hold]').click();
  const dialog = page.locator('dialog[data-edit-hold-dialog]');
  await expect(dialog.locator('[data-edit-hold-submit]')).toBeEnabled();
  await expect(dialog.locator('[data-edit-hold-name]')).toHaveValue('Presa da modificare');
  await expect(dialog.locator('[data-edit-hold-type]')).toHaveValue('tacca');
  await expect(dialog.locator('[data-edit-hold-anchoring]')).toHaveValue('viti');
  await dialog.locator('[data-edit-hold-name]').fill('Da non salvare');
  await dialog.locator('[data-edit-hold-cancel]').click();
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual([]);

  // Nome obbligatorio: errore nel dialog, nessuna richiesta.
  await tile.locator('[data-edit-hold]').click();
  await expect(dialog.locator('[data-edit-hold-submit]')).toBeEnabled();
  await dialog.locator('[data-edit-hold-name]').fill('   ');
  await dialog.locator('[data-edit-hold-submit]').click();
  await expect(dialog.locator('[data-edit-hold-error]')).toHaveText('Inserisci un nome per la presa.');
  await expect(dialog.locator('[data-edit-hold-name]')).toHaveAttribute('aria-invalid', 'true');
  expect(writes).toEqual([]);

  await dialog.locator('[data-edit-hold-name]').fill('  Presa modificata  ');
  await dialog.locator('[data-edit-hold-type]').selectOption('volume');
  await dialog.locator('[data-edit-hold-anchoring]').selectOption('viti-e-bullone');
  await dialog.locator('[data-edit-hold-submit]').click();
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual([`PUT /api/hold-sets/${set.id}/holds/Hold1`]);
  await expect(page.locator('[data-page-notice]')).toHaveText('Presa "Presa modificata" aggiornata.');
  await expect(tile.locator('h3')).toHaveText('Presa modificata');
  await expect(tile.locator('[data-hold-type]')).toHaveText('Volume');
  await expect(tile.locator('[data-hold-type]')).toHaveAttribute('data-hold-type', 'volume');
  await expect(tile.locator('[data-hold-anchoring]')).toHaveText('Viti e bullone');

  // Manifest e hold.json aggiornati; il colore rilevato al caricamento resta invariato.
  const [saved] = await setHolds(request, set.id);
  expect(saved).toMatchObject({ id: 'Hold1', name: 'Presa modificata', type: 'volume', anchoring: 'viti-e-bullone', color: '#F0C010' });
  expect(readHoldJson(set.id, 'Hold1')).toEqual({ name: 'Presa modificata', type: 'volume', anchoring: 'viti-e-bullone', color: '#F0C010' });

  // Dopo un ricaricamento la card mostra i dati salvati.
  await page.reload();
  await expect(tile.locator('h3')).toHaveText('Presa modificata');
  await expect(tile.locator('[data-hold-anchoring]')).toHaveText('Viti e bullone');
});

test('il modale di dettaglio mostra dati anagrafici, misure coerenti con il GLB e quote 3D', async ({ page, request }) => {
  const model = FIXTURE_MODELS.blue;
  const set = await createTemporarySet(request, 'misure', '#F2C200');
  await uploadHoldViaApi(request, set.id, fixtureGlb('blue'), {
    type: 'macro', anchoring: 'bullone', name: 'Blocco blu', color: model.color, preview: true,
  });
  await waitForCollidersReady(request, set.id);
  await page.goto(`/#/anagrafica/${set.id}`);
  await page.locator('[data-hold-id="Hold1"] [data-details]').click();

  const dialog = page.locator('[data-details-dialog]');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-details-title]')).toHaveText('Blocco blu');
  await expect(dialog.getByRole('heading', { name: 'Dati anagrafici' })).toBeVisible();
  await expect(dialog.locator('[data-details-set]')).toHaveText(set.name);
  await expect(dialog.locator('[data-details-type]')).toHaveText('Macro');
  await expect(dialog.locator('[data-details-type]')).toHaveAttribute('data-code', 'macro');
  await expect(dialog.locator('[data-details-anchoring]')).toHaveText('Bullone');
  await expect(dialog.locator('[data-details-color]')).toHaveText('#2D6FD6');
  await expect(dialog.locator('[data-details-collider]')).toHaveText('Pronto');
  await expect(dialog.locator('[data-details-canvas]')).toBeVisible({ timeout: 60_000 });

  // Pannello misure: bounding box del GLB in millimetri (tolleranza 1 mm) e testo formattato.
  await expect(dialog.locator('[data-measure-width]')).not.toHaveAttribute('data-value-mm', '');
  expect(Math.abs(await measure(dialog, 'width') - model.widthMm)).toBeLessThanOrEqual(1);
  expect(Math.abs(await measure(dialog, 'height') - model.heightMm)).toBeLessThanOrEqual(1);
  expect(Math.abs(await measure(dialog, 'depth') - model.depthMm)).toBeLessThanOrEqual(1);
  await expect(dialog.locator('[data-measure-width]')).toHaveText('150 mm');
  await expect(dialog.locator('[data-measure-height]')).toHaveText('110 mm');
  await expect(dialog.locator('[data-measure-depth]')).toHaveText('55,0 mm');

  // Quote 3D: tre etichette sugli assi, nascoste e mostrate dall'interruttore.
  const labels = dialog.locator('[data-measure-label]');
  await expect(labels).toHaveCount(3);
  await expect(dialog.locator('[data-measure-label="x"]')).toHaveText('150 mm');
  await expect(dialog.locator('[data-measure-label="y"]')).toHaveText('110 mm');
  await expect(dialog.locator('[data-measure-label="z"]')).toHaveText('55,0 mm');
  for (const label of await labels.all()) await expect(label).toBeVisible();
  const toggle = dialog.locator('[data-details-measure-toggle]');
  await expect(toggle).toBeChecked();
  await dialog.getByText('Mostra misure').click();
  await expect(toggle).not.toBeChecked();
  for (const label of await labels.all()) await expect(label).toBeHidden();

  // Il modello e mostrato con il proprio colore (blu), non con quello del set (giallo).
  const [red, green, blue] = await averageScreenshotColor(page, dialog.locator('[data-details-viewport]'));
  expect(blue).toBeGreaterThan(red + 40);
  expect(blue).toBeGreaterThan(green);

  await dialog.getByText('Mostra misure').click();
  await expect(toggle).toBeChecked();
  for (const label of await labels.all()) await expect(label).toBeVisible();

  await dialog.locator('[data-close-details]').click();
  await expect(dialog).toBeHidden();
  await expect(dialog.locator('[data-details-canvas]')).toHaveCount(0);
  await expect(dialog.locator('[data-measure-label]')).toHaveCount(0);
});

test('le misure di una presa reale coincidono con il bounding box del suo GLB', async ({ page }) => {
  const bounds = glbBoundsMm(appFile('holds/Hold1/hold1.glb'));
  await page.goto('/#/anagrafica');
  const section = page.locator(`[data-set-list] [data-set-id="${BASE_SET_ID}"]`);
  await section.locator('[data-carousel-hold="Hold1"]').click();
  const dialog = page.locator('[data-details-dialog]');
  await expect(dialog.locator('[data-details-title]')).toHaveText(holdName('Hold1'));
  // Presa della fixture: anagrafica scritta da prepare-hold-sets.mjs, colore non rilevato.
  await expect(dialog.locator('[data-details-type]')).toHaveText('Maniglione (jug)');
  await expect(dialog.locator('[data-details-anchoring]')).toHaveText('Bullone');
  await expect(dialog.locator('[data-details-color]')).toHaveText('Non rilevato');
  await expect(dialog.locator('[data-details-canvas]')).toBeVisible({ timeout: 60_000 });
  await expect(dialog.locator('[data-measure-width]')).not.toHaveAttribute('data-value-mm', '');
  expect(Math.abs(await measure(dialog, 'width') - bounds.widthMm)).toBeLessThanOrEqual(1);
  expect(Math.abs(await measure(dialog, 'height') - bounds.heightMm)).toBeLessThanOrEqual(1);
  expect(Math.abs(await measure(dialog, 'depth') - bounds.depthMm)).toBeLessThanOrEqual(1);
  await dialog.locator('[data-close-details]').click();
  await expect(dialog).toBeHidden();
});
