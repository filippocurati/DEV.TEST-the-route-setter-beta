import { expect, test, type Page } from '@playwright/test';
import { fixtureGlb } from './support/glbFixtures';
import { BASE_SET_COLOR, BASE_SET_DESCRIPTION, BASE_SET_ID, BASE_SET_NAME, holdName, workspaceUrl } from './support/holdSets';
import {
  addHoldThroughDialog, averageOpaqueColor, averageScreenshotColor, createTemporarySet, deleteTemporarySets,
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
  expect(pageErrors.get(page), 'Nessuna eccezione JavaScript in tracciatura').toEqual([]);
});

test('scelta del set per nome: i set vuoti non sono selezionabili e il catalogo mostra solo le prese del set col loro colore', async ({ page, request }) => {
  const empty = await createTemporarySet(request, 'vuoto', '#22AA55');
  // Set giallo con una presa blu: il colore del set e indicativo e non tinge la presa.
  const chosen = await createTemporarySet(request, 'scelto', '#F2C200', 'Set scelto per la tracciatura');
  await addHoldThroughDialog(page, chosen.id, fixtureGlb('blue'), { type: 'svaso', anchoring: 'viti', name: 'Svaso blu' });

  await page.goto('/#/tracciatura');
  const picker = page.locator('[data-view="tracing-picker"]');
  await expect(picker).toBeVisible();
  const list = picker.locator('[data-tracing-set-list]');
  const base = list.locator(`[data-set-id="${BASE_SET_ID}"]`);
  await expect(base.locator('.set-choice-title')).toHaveText(BASE_SET_NAME);
  await expect(base.locator('.set-choice-description')).toHaveText(BASE_SET_DESCRIPTION);
  await expect(base.locator('.set-card-meta')).toHaveText(`2 prese · ${BASE_SET_COLOR}`);
  await expect(base.locator('[data-choose-set]')).toBeEnabled();
  await expect(list.locator(`[data-set-id="${chosen.id}"] .set-choice-title`)).toHaveText(chosen.name);
  await expect(list.locator(`[data-set-id="${empty.id}"] .set-choice-description`)).toHaveCount(0);
  await expect(list.locator(`[data-set-id="${empty.id}"] [data-choose-set]`)).toBeDisabled();
  await expect(list.locator(`[data-set-id="${empty.id}"]`)).toContainText('Nessuna presa nel set: caricale dall’anagrafica.');
  await expect(list.locator(`[data-set-id="${empty.id}"] a`)).toHaveAttribute('href', `#/anagrafica/${empty.id}`);
  // Un click sul set vuoto non porta nello spazio di lavoro.
  await list.locator(`[data-set-id="${empty.id}"] [data-choose-set]`).click({ force: true });
  await expect(picker).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-route', 'tracing-picker');

  const catalogRequests: string[] = [];
  page.on('request', (sent) => {
    const path = new URL(sent.url()).pathname;
    if (/^\/api\/hold-sets\/[^/]+\/holds$/.test(path) || path === '/api/holds') catalogRequests.push(path);
  });
  await list.locator(`[data-set-id="${chosen.id}"] [data-choose-set]`).click();
  await expect(page.locator('html')).toHaveAttribute('data-route', 'workspace');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(`#/tracciatura/${chosen.id}`);
  await expect(page.getByRole('status')).toHaveText('Parete pronta', { timeout: 60_000 });

  // Intestazione con il nome del set attivo e catalogo limitato al set scelto (nessuna presa del set di base).
  const active = page.locator('[data-active-set]');
  await expect(active).toBeVisible();
  await expect(active).toHaveAttribute('data-set-id', chosen.id);
  await expect(page.locator('[data-active-set-name]')).toHaveText(chosen.name);
  await expect(active).toHaveAttribute('title', `${chosen.name} · Set scelto per la tracciatura · 1 presa · #F2C200`);
  await expect(active.locator('[data-swatch-color]')).toHaveAttribute('data-swatch-color', '#F2C200');
  await expect(page).toHaveTitle(`${chosen.name} · Tracciatura · The Route Setter`);
  const cards = page.locator('[data-catalog-list] .hold-card');
  await expect(cards).toHaveCount(1);
  await expect(page.locator('[data-catalog-count]')).toHaveText('1');
  await expect(cards.first()).toHaveAttribute('data-hold-id', 'Hold1');
  await expect(cards.first().locator('h3')).toHaveText('Svaso blu');
  await expect(cards.first().getByAltText('Anteprima Svaso blu')).toBeVisible();
  await expect(page.getByRole('heading', { name: holdName('Hold1'), exact: true })).toHaveCount(0);
  expect(catalogRequests).toEqual([`/api/hold-sets/${chosen.id}/holds`]);
  // La miniatura del catalogo e blu: la presa conserva il proprio colore nel set giallo.
  const [red, , blue] = await averageOpaqueColor(page, '[data-catalog-list] [data-hold-id="Hold1"] img');
  expect(blue).toBeGreaterThan(red + 40);

  // La presa del set entra in scena caricando modello e collider del set.
  const assets: string[] = [];
  page.on('request', (sent) => { assets.push(new URL(sent.url()).pathname); });
  await cards.first().getByRole('button', { name: 'Utilizza' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Svaso blu aggiunta alla scena.', { timeout: 120_000 });
  expect(await page.evaluate(() => window.__ROUTE_SETTER_SCENE__!.holdInstanceIds)).toEqual(['Hold1']);
  expect(assets).toContain(`/api/hold-sets/${chosen.id}/holds/Hold1/model`);
  expect(assets).toContain(`/api/hold-sets/${chosen.id}/holds/Hold1/collider`);
  await expect(page.locator('[data-catalog-list]')).toHaveText('Tutte le prese sono in scena.');

  // Dettagli dalla scena: dati anagrafici del set attivo e modello col colore originale.
  await page.getByRole('toolbar', { name: 'Azioni presa selezionata' }).getByRole('button', { name: 'Dettagli' }).click();
  const dialog = page.locator('[data-details-dialog]');
  await expect(dialog.locator('[data-details-title]')).toHaveText('Svaso blu');
  await expect(dialog.locator('[data-details-set]')).toHaveText(chosen.name);
  await expect(dialog.locator('[data-details-type]')).toHaveText('Svaso (sloper)');
  await expect(dialog.locator('[data-details-anchoring]')).toHaveText('Viti');
  await expect(dialog.locator('[data-details-color]')).toHaveText('#2D6FD6');
  await expect(dialog.locator('[data-details-canvas]')).toBeVisible({ timeout: 60_000 });
  await expect(dialog.locator('[data-measure-width]')).toHaveAttribute('data-value-mm', '150.0');
  await dialog.getByText('Mostra misure').click();
  const [modelRed, , modelBlue] = await averageScreenshotColor(page, dialog.locator('[data-details-viewport]'));
  expect(modelBlue).toBeGreaterThan(modelRed + 40);
  await dialog.locator('[data-close-details]').click();
  await expect(dialog).toBeHidden();
});

test('“Cambia set” e “Home” escono dallo spazio di lavoro ricaricando la pagina', async ({ page }) => {
  await page.goto(workspaceUrl());
  await expect(page.getByRole('status')).toHaveText('Parete pronta', { timeout: 60_000 });
  await expect(page.locator('[data-active-set]')).toHaveAttribute('data-set-id', BASE_SET_ID);
  await expect(page.locator('[data-active-set-name]')).toHaveText(BASE_SET_NAME);
  await expect(page.locator('[data-catalog-list] .hold-card')).toHaveCount(2);

  // L'uscita ricarica il documento: scena, WebGL e listener non sopravvivono.
  await page.evaluate(() => { (window as Window & { __E2E_MARKER__?: boolean }).__E2E_MARKER__ = true; });
  await page.locator('[data-change-set]').click();
  await expect(page.locator('[data-view="tracing-picker"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#/tracciatura');
  expect(await page.evaluate(() => (window as Window & { __E2E_MARKER__?: boolean }).__E2E_MARKER__)).toBeUndefined();
  expect(await page.evaluate(() => window.__ROUTE_SETTER_SCENE__)).toBeUndefined();
  await expect(page.locator('canvas')).toHaveCount(0);

  await page.locator(`[data-set-id="${BASE_SET_ID}"] [data-choose-set]`).click();
  await expect(page.getByRole('status')).toHaveText('Parete pronta', { timeout: 60_000 });
  await page.locator('[data-go-home]').click();
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  expect(await page.evaluate(() => window.__ROUTE_SETTER_SCENE__)).toBeUndefined();
});

test('un set inesistente in tracciatura mostra un avviso e torna alla scelta del set', async ({ page }) => {
  await page.goto(workspaceUrl('set-inesistente'));
  const picker = page.locator('[data-view="tracing-picker"]');
  await expect(picker).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#/tracciatura');
  await expect(picker.locator('[data-page-notice]')).toHaveText('Il set scelto non esiste più: selezionane un altro.');
  await expect(picker.locator('[data-page-notice]')).toHaveAttribute('data-tone', 'error');
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(picker.locator(`[data-set-id="${BASE_SET_ID}"] [data-choose-set]`)).toBeEnabled();
});
