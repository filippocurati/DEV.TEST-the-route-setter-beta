import { expect, test, type Page } from '@playwright/test';
import { BASE_SET_COLOR, BASE_SET_DESCRIPTION, BASE_SET_ID, holdName, workspaceUrl } from './support/holdSets';
import { createTemporarySet, deleteTemporarySets, UPLOAD_MODELS, uploadThroughDetail } from './support/setFixtures';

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

test('scelta del set: i set vuoti non sono selezionabili e il catalogo mostra solo le prese del set', async ({ page, request }) => {
  const empty = await createTemporarySet(request, 'vuoto', '#22AA55');
  const chosen = await createTemporarySet(request, 'scelto', '#2D6FD6');
  await uploadThroughDetail(page, chosen.id, [UPLOAD_MODELS.hold7]);

  await page.goto('/#/tracciatura');
  const picker = page.locator('[data-view="tracing-picker"]');
  await expect(picker).toBeVisible();
  const list = picker.locator('[data-tracing-set-list]');
  await expect(list.locator(`[data-set-id="${BASE_SET_ID}"] .set-choice-title`)).toHaveText(BASE_SET_DESCRIPTION);
  await expect(list.locator(`[data-set-id="${BASE_SET_ID}"] .set-card-meta`)).toHaveText(`2 prese · ${BASE_SET_COLOR}`);
  await expect(list.locator(`[data-set-id="${BASE_SET_ID}"] [data-choose-set]`)).toBeEnabled();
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

  // Intestazione con il set attivo e catalogo limitato al set scelto (nessuna presa del set di base).
  const active = page.locator('[data-active-set]');
  await expect(active).toBeVisible();
  await expect(active).toHaveAttribute('data-set-id', chosen.id);
  await expect(page.locator('[data-active-set-description]')).toHaveText(chosen.description);
  await expect(active.locator('[data-swatch-color]')).toHaveAttribute('data-swatch-color', '#2D6FD6');
  await expect(page).toHaveTitle(`${chosen.description} · Tracciatura · The Route Setter`);
  const cards = page.locator('[data-catalog-list] .hold-card');
  await expect(cards).toHaveCount(1);
  await expect(page.locator('[data-catalog-count]')).toHaveText('1');
  await expect(cards.first()).toHaveAttribute('data-hold-id', 'Hold1');
  await expect(cards.first().locator('h3')).toHaveText('hold7');
  await expect(cards.first().getByAltText('Anteprima hold7')).toBeVisible();
  await expect(page.getByRole('heading', { name: holdName('Hold1'), exact: true })).toHaveCount(0);
  expect(catalogRequests).toEqual([`/api/hold-sets/${chosen.id}/holds`]);

  // La presa del set entra in scena caricando modello e collider del set.
  const assets: string[] = [];
  page.on('request', (sent) => { assets.push(new URL(sent.url()).pathname); });
  await cards.first().getByRole('button', { name: 'Utilizza' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('hold7 aggiunta alla scena.', { timeout: 120_000 });
  expect(await page.evaluate(() => window.__ROUTE_SETTER_SCENE__!.holdInstanceIds)).toEqual(['Hold1']);
  expect(assets).toContain(`/api/hold-sets/${chosen.id}/holds/Hold1/model`);
  expect(assets).toContain(`/api/hold-sets/${chosen.id}/holds/Hold1/collider`);
  await expect(page.locator('[data-catalog-list]')).toHaveText('Tutte le prese sono in scena.');
});

test('“Cambia set” e “Home” escono dallo spazio di lavoro ricaricando la pagina', async ({ page }) => {
  await page.goto(workspaceUrl());
  await expect(page.getByRole('status')).toHaveText('Parete pronta', { timeout: 60_000 });
  await expect(page.locator('[data-active-set]')).toHaveAttribute('data-set-id', BASE_SET_ID);
  await expect(page.locator('[data-active-set-description]')).toHaveText(BASE_SET_DESCRIPTION);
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
