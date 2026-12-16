import { expect, test, type Page } from '@playwright/test';
import { BASE_SET_ID } from './support/holdSets';
import { createTemporarySet, deleteTemporarySets, temporaryDescription, type HoldSetDto } from './support/setFixtures';

const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
});
test.afterEach(async ({ page, request }) => {
  await deleteTemporarySets(request);
  expect(pageErrors.get(page), 'Nessuna eccezione JavaScript in anagrafica').toEqual([]);
});

test('crea un set validando la descrizione e apre il suo dettaglio', async ({ page, request }) => {
  const writes: string[] = [];
  page.on('request', (sent) => {
    if (sent.method() !== 'GET' && new URL(sent.url()).pathname.startsWith('/api/hold-sets')) writes.push(sent.method());
  });
  await page.goto('/#/anagrafica');
  const registry = page.locator('[data-view="registry"]');
  await expect(registry).toBeVisible();
  // Il set di base della fixture e elencato con le sue prese.
  await expect(registry.locator(`[data-set-id="${BASE_SET_ID}"] [data-set-hold-count]`)).toHaveAttribute('data-set-hold-count', '2');

  await registry.locator('[data-create-set]').click();
  const form = page.locator('dialog[data-set-form-dialog]');
  await expect(form).toBeVisible();
  await expect(form.getByRole('heading', { name: 'Nuovo set di prese' })).toBeVisible();

  // Descrizione vuota o di soli spazi: errore nel form, dialog aperto e nessuna richiesta al backend.
  for (const value of ['', '    ']) {
    await form.locator('[data-set-description]').fill(value);
    await form.locator('[data-set-form-submit]').click();
    await expect(form.locator('[data-set-form-error]')).toHaveText('Inserisci una descrizione per il set.');
    await expect(form.locator('[data-set-description]')).toHaveAttribute('aria-invalid', 'true');
    await expect(form).toBeVisible();
  }
  expect(writes).toEqual([]);

  const description = temporaryDescription('creazione');
  await form.locator('[data-set-description]').fill(`  ${description}  `);
  await form.locator('[data-set-color]').fill('#3366cc');
  await expect(form.locator('[data-set-color-value]')).toHaveText('#3366CC');
  await form.locator('[data-set-form-submit]').click();
  await expect(form).toHaveCount(0);

  // Dopo la creazione si apre il dettaglio del nuovo set, ancora vuoto.
  const detail = page.locator('[data-view="set-detail"]');
  await expect(detail).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-route', 'set-detail');
  const setId = await page.evaluate(() => window.location.hash.replace('#/anagrafica/', ''));
  expect(setId).toMatch(/^set-[0-9a-f]{12}$/);
  await expect(detail.locator('#page-title')).toHaveText(description);
  await expect(detail.locator('[data-set-meta]')).toHaveText('0 prese · colore #3366CC');
  await expect(detail.locator('[data-empty-state]')).toContainText('Nessuna presa');
  expect(writes).toEqual(['POST']);

  // Il backend ha salvato descrizione ripulita e colore maiuscolo.
  const saved = await (await request.get(`/api/hold-sets/${setId}`)).json() as HoldSetDto;
  expect(saved).toMatchObject({ id: setId, description, color: '#3366CC', holdCount: 0 });

  await page.locator('.breadcrumbs').getByRole('link', { name: 'Anagrafica set prese' }).click();
  const card = page.locator(`[data-set-list] [data-set-id="${setId}"]`);
  await expect(card.locator('[data-open-set]')).toHaveText(description);
  await expect(card.locator('[data-set-hold-count]')).toHaveText('0 prese');
  await expect(card).toContainText('#3366CC');
  await expect(card.locator('[data-swatch-color]')).toHaveAttribute('data-swatch-color', '#3366CC');
});

test('annullare la creazione non crea set', async ({ page, request }) => {
  const before = (await (await request.get('/api/hold-sets')).json() as HoldSetDto[]).length;
  await page.goto('/#/anagrafica');
  await page.locator('[data-create-set]').click();
  const form = page.locator('dialog[data-set-form-dialog]');
  await form.locator('[data-set-description]').fill(temporaryDescription('annullato'));
  await form.locator('[data-set-form-cancel]').click();
  await expect(form).toHaveCount(0);
  await expect(page.locator('[data-view="registry"]')).toBeVisible();
  expect((await (await request.get('/api/hold-sets')).json() as HoldSetDto[]).length).toBe(before);
});

test('modifica descrizione e colore dalla card dell’elenco', async ({ page, request }) => {
  const set = await createTemporarySet(request, 'modifica', '#3366CC');
  await page.goto('/#/anagrafica');
  const card = page.locator(`[data-set-id="${set.id}"]`);
  await card.locator('[data-edit-set]').click();
  const form = page.locator('dialog[data-set-form-dialog]');
  await expect(form.getByRole('heading', { name: 'Modifica set di prese' })).toBeVisible();
  await expect(form.locator('[data-set-description]')).toHaveValue(set.description);
  await expect(form.locator('[data-set-color]')).toHaveValue('#3366cc');

  await form.locator('[data-set-description]').fill('');
  await form.locator('[data-set-form-submit]').click();
  await expect(form.locator('[data-set-form-error]')).toHaveText('Inserisci una descrizione per il set.');

  const description = `${set.description} rinominato`;
  await form.locator('[data-set-description]').fill(description);
  await form.locator('[data-set-color]').fill('#cc3366');
  await form.locator('[data-set-form-submit]').click();
  await expect(form).toHaveCount(0);
  // Set senza prese: nessuna anteprima da rigenerare.
  await expect(page.locator('[data-page-notice]')).toHaveText(/^Set aggiornato\./);
  await expect(card.locator('[data-open-set]')).toHaveText(description);
  await expect(card).toContainText('#CC3366');

  const saved = await (await request.get(`/api/hold-sets/${set.id}`)).json() as HoldSetDto;
  expect(saved).toMatchObject({ id: set.id, description, color: '#CC3366', createdAt: set.createdAt });
});

test('elimina un set solo dopo la conferma', async ({ page, request }) => {
  const set = await createTemporarySet(request, 'eliminazione');
  await page.goto('/#/anagrafica');
  const card = page.locator(`[data-set-id="${set.id}"]`);
  const confirm = page.locator('dialog[data-confirm-dialog]');

  await card.locator('[data-delete-set]').click();
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText(`Il set "${set.description}" verrà eliminato definitivamente.`);
  await confirm.locator('[data-confirm-cancel]').click();
  await expect(confirm).toHaveCount(0);
  await expect(card).toBeVisible();
  expect((await request.get(`/api/hold-sets/${set.id}`)).status()).toBe(200);

  await card.locator('[data-delete-set]').click();
  await confirm.locator('[data-confirm-accept]').click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('[data-page-notice]')).toHaveText(`Set "${set.description}" eliminato.`);
  await expect(page.locator('[data-page-notice]')).toHaveAttribute('data-tone', 'success');
  expect((await request.get(`/api/hold-sets/${set.id}`)).status()).toBe(404);
  // Il set di base resta disponibile.
  await expect(page.locator(`[data-set-id="${BASE_SET_ID}"]`)).toBeVisible();
});

test('un set inesistente in anagrafica riporta all’elenco con un avviso', async ({ page }) => {
  await page.goto('/#/anagrafica/set-inesistente');
  await expect(page.locator('[data-view="registry"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#/anagrafica');
  await expect(page.locator('[data-page-notice]')).toHaveText('Il set richiesto non esiste: scegli un set dall’elenco.');
  await expect(page.locator('[data-page-notice]')).toHaveAttribute('data-tone', 'error');
});
