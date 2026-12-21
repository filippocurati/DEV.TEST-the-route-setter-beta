import { expect, test, type Page } from '@playwright/test';
import { BASE_SET_ID } from './support/holdSets';
import { createTemporarySet, deleteTemporarySets, temporaryName, type HoldSetDto } from './support/setFixtures';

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

test('crea un set con nome obbligatorio e descrizione facoltativa e apre il suo dettaglio', async ({ page, request }) => {
  const writes: string[] = [];
  page.on('request', (sent) => {
    if (sent.method() !== 'GET' && new URL(sent.url()).pathname.startsWith('/api/hold-sets')) writes.push(sent.method());
  });
  await page.goto('/#/anagrafica');
  const registry = page.locator('[data-view="registry"]');
  await expect(registry).toBeVisible();
  // Il set di base della fixture e elencato a tutta larghezza con le sue prese.
  await expect(registry.locator(`[data-set-id="${BASE_SET_ID}"] [data-set-hold-count]`)).toHaveAttribute('data-set-hold-count', '2');

  await registry.locator('[data-create-set]').click();
  const form = page.locator('dialog[data-set-form-dialog]');
  await expect(form).toBeVisible();
  await expect(form.getByRole('heading', { name: 'Nuovo set di prese' })).toBeVisible();
  await expect(form.locator('[data-set-name]')).toBeFocused();
  // Il colore e solo indicativo: il form lo dice esplicitamente.
  await expect(form.locator('[data-set-form-hint]')).toHaveText(/le prese mantengono il proprio colore/);

  // Nome vuoto o di soli spazi: errore nel form, dialog aperto e nessuna richiesta al backend.
  await form.locator('[data-set-description]').fill('Descrizione senza nome');
  for (const value of ['', '    ']) {
    await form.locator('[data-set-name]').fill(value);
    await form.locator('[data-set-form-submit]').click();
    await expect(form.locator('[data-set-form-error]')).toHaveText('Inserisci un nome per il set.');
    await expect(form.locator('[data-set-name]')).toHaveAttribute('aria-invalid', 'true');
    await expect(form).toBeVisible();
  }
  expect(writes).toEqual([]);
  await expect(form.locator('[data-set-name]')).toHaveAttribute('maxlength', '80');
  await expect(form.locator('[data-set-description]')).toHaveAttribute('maxlength', '500');

  // Descrizione facoltativa: la si svuota e il contatore torna a zero.
  await form.locator('[data-set-description]').fill('');
  await expect(form.locator('[data-set-description-counter]')).toHaveText('0/500');
  const name = temporaryName('creazione');
  await form.locator('[data-set-name]').fill(`  ${name}  `);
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
  await expect(detail.locator('#page-title')).toHaveText(name);
  await expect(detail.locator('[data-set-description-text]')).toBeHidden();
  await expect(detail.locator('[data-set-meta] .meta-pill')).toHaveText(['0 prese', 'Colore #3366CC']);
  await expect(detail.locator('[data-empty-state]')).toContainText('Nessuna presa');
  expect(writes).toEqual(['POST']);

  // Il backend ha salvato nome ripulito, descrizione vuota e colore maiuscolo.
  const saved = await (await request.get(`/api/hold-sets/${setId}`)).json() as HoldSetDto;
  expect(saved).toMatchObject({ id: setId, name, description: '', color: '#3366CC', holdCount: 0 });

  await page.locator('.breadcrumbs').getByRole('link', { name: 'Anagrafica set prese' }).click();
  const section = page.locator(`[data-set-list] [data-set-id="${setId}"]`);
  await expect(section.locator('[data-open-set]')).toHaveText(name);
  await expect(section.locator('[data-set-description-text]')).toHaveCount(0);
  await expect(section.locator('[data-set-hold-count]')).toHaveText('0 prese');
  await expect(section.locator('[data-set-color-value]')).toHaveText('#3366CC');
  await expect(section.locator('[data-swatch-color]')).toHaveAttribute('data-swatch-color', '#3366CC');
  await section.scrollIntoViewIfNeeded();
  await expect(section.locator('[data-carousel-empty]')).toBeVisible();
});

test('annullare la creazione non crea set', async ({ page, request }) => {
  const before = (await (await request.get('/api/hold-sets')).json() as HoldSetDto[]).length;
  await page.goto('/#/anagrafica');
  await page.locator('[data-create-set]').click();
  const form = page.locator('dialog[data-set-form-dialog]');
  await form.locator('[data-set-name]').fill(temporaryName('annullato'));
  await form.locator('[data-set-form-cancel]').click();
  await expect(form).toHaveCount(0);
  await expect(page.locator('[data-view="registry"]')).toBeVisible();
  expect((await (await request.get('/api/hold-sets')).json() as HoldSetDto[]).length).toBe(before);
});

test('modifica nome, descrizione e colore dalla sezione dell’elenco', async ({ page, request }) => {
  const set = await createTemporarySet(request, 'modifica', '#3366CC', 'Descrizione iniziale');
  await page.goto('/#/anagrafica');
  await page.locator('[data-set-search]').fill(set.name);
  const section = page.locator(`[data-set-list] [data-set-id="${set.id}"]`);
  await expect(section.locator('[data-set-description-text]')).toHaveText('Descrizione iniziale');
  await section.locator('[data-edit-set]').click();
  const form = page.locator('dialog[data-set-form-dialog]');
  await expect(form.getByRole('heading', { name: 'Modifica set di prese' })).toBeVisible();
  await expect(form.locator('[data-set-name]')).toHaveValue(set.name);
  await expect(form.locator('[data-set-description]')).toHaveValue('Descrizione iniziale');
  await expect(form.locator('[data-set-color]')).toHaveValue('#3366cc');

  await form.locator('[data-set-name]').fill('');
  await form.locator('[data-set-form-submit]').click();
  await expect(form.locator('[data-set-form-error]')).toHaveText('Inserisci un nome per il set.');

  const name = `${set.name} bis`;
  await form.locator('[data-set-name]').fill(name);
  await form.locator('[data-set-description]').fill('  Nuova descrizione del set  ');
  await form.locator('[data-set-color]').fill('#cc3366');
  await form.locator('[data-set-form-submit]').click();
  await expect(form).toHaveCount(0);
  await expect(page.locator('[data-page-notice]')).toHaveText(`Set "${name}" aggiornato.`);
  // L'elenco viene ricaricato: il filtro testuale (sul vecchio nome) continua a trovare il set.
  await expect(section.locator('[data-open-set]')).toHaveText(name);
  await expect(section.locator('[data-set-description-text]')).toHaveText('Nuova descrizione del set');
  await expect(section.locator('[data-set-color-value]')).toHaveText('#CC3366');

  const saved = await (await request.get(`/api/hold-sets/${set.id}`)).json() as HoldSetDto;
  expect(saved).toMatchObject({ id: set.id, name, description: 'Nuova descrizione del set', color: '#CC3366', createdAt: set.createdAt });

  // La descrizione si puo anche togliere.
  await section.locator('[data-edit-set]').click();
  await form.locator('[data-set-description]').fill('');
  await form.locator('[data-set-form-submit]').click();
  await expect(form).toHaveCount(0);
  await expect(section.locator('[data-set-description-text]')).toHaveCount(0);
  expect(((await (await request.get(`/api/hold-sets/${set.id}`)).json()) as HoldSetDto).description).toBe('');
});

test('elimina un set solo dopo la conferma', async ({ page, request }) => {
  const set = await createTemporarySet(request, 'eliminazione');
  await page.goto('/#/anagrafica');
  await page.locator('[data-set-search]').fill(set.name);
  const section = page.locator(`[data-set-list] [data-set-id="${set.id}"]`);
  const confirm = page.locator('dialog[data-confirm-dialog]');

  await section.locator('[data-delete-set]').click();
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText(`Il set "${set.name}" verrà eliminato definitivamente.`);
  await confirm.locator('[data-confirm-cancel]').click();
  await expect(confirm).toHaveCount(0);
  await expect(section).toBeVisible();
  expect((await request.get(`/api/hold-sets/${set.id}`)).status()).toBe(200);

  await section.locator('[data-delete-set]').click();
  await confirm.locator('[data-confirm-accept]').click();
  await expect(section).toHaveCount(0);
  await expect(page.locator('[data-page-notice]')).toHaveText(`Set "${set.name}" eliminato.`);
  await expect(page.locator('[data-page-notice]')).toHaveAttribute('data-tone', 'success');
  expect((await request.get(`/api/hold-sets/${set.id}`)).status()).toBe(404);
  // Il set di base resta disponibile.
  await page.locator('[data-set-search]').fill('');
  await expect(page.locator(`[data-set-id="${BASE_SET_ID}"]`)).toBeVisible();
});

test('un set inesistente in anagrafica riporta all’elenco con un avviso', async ({ page }) => {
  await page.goto('/#/anagrafica/set-inesistente');
  await expect(page.locator('[data-view="registry"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#/anagrafica');
  await expect(page.locator('[data-page-notice]')).toHaveText('Il set richiesto non esiste: scegli un set dall’elenco.');
  await expect(page.locator('[data-page-notice]')).toHaveAttribute('data-tone', 'error');
});
