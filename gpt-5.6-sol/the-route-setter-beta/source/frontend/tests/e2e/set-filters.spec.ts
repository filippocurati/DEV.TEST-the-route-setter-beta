import { expect, test, type Page } from '@playwright/test';
import { BASE_SET_ID } from './support/holdSets';
import { createTemporarySet, deleteTemporarySets, type HoldSetDto } from './support/setFixtures';

const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
});
test.afterEach(async ({ page, request }) => {
  await deleteTemporarySets(request);
  expect(pageErrors.get(page), 'Nessuna eccezione JavaScript nei filtri dell’anagrafica').toEqual([]);
});

/** Identificativi delle sezioni visibili nell'elenco, nell'ordine mostrato. */
async function visibleSets(page: Page): Promise<string[]> {
  return page.locator('[data-set-list] > [data-set-id]').evaluateAll(sections =>
    sections.map(section => (section as HTMLElement).dataset.setId ?? ''));
}

test('filtra per testo su nome e descrizione e azzera i filtri', async ({ page, request }) => {
  // Parola univoca per isolare i set di questo test da quelli della fixture e di altre esecuzioni.
  const tag = `filtro${Date.now().toString(36)}`;
  const alfa = await createTemporarySet(request, `${tag} Alfa`, '#F2C200', 'Prese gialle per la placca');
  const beta = await createTemporarySet(request, `${tag} Beta`, '#2D6FD6', 'Svasi blu da strapiombo');
  const total = (await (await request.get('/api/hold-sets')).json() as HoldSetDto[]).length;

  await page.goto('/#/anagrafica');
  const search = page.locator('[data-set-search]');
  const count = page.locator('[data-set-result-count]');
  await expect(page.locator(`[data-set-list] [data-set-id="${BASE_SET_ID}"]`)).toBeVisible();
  await expect(count).toHaveText(`${total} set`);

  // Il testo cerca nel nome: tutte le parole devono comparire, senza distinzione di maiuscole.
  await search.fill(`${tag.toUpperCase()} alfa`);
  await expect.poll(() => visibleSets(page)).toEqual([alfa.id]);
  await expect(count).toHaveText(`1 di ${total} set`);
  await expect(page.locator('[data-set-filters]')).toHaveAttribute('data-filtering', 'true');

  // ...e nella descrizione, ignorando gli accenti.
  await search.fill(`${tag} STRÀPIOMBO`);
  await expect.poll(() => visibleSets(page)).toEqual([beta.id]);
  await search.fill('placca');
  await expect.poll(() => visibleSets(page)).toEqual([alfa.id]);

  // Il filtro sopravvive al ricaricamento della pagina (sessione del browser).
  await page.reload();
  await expect(search).toHaveValue('placca');
  await expect.poll(() => visibleSets(page)).toEqual([alfa.id]);

  // Nessun risultato: stato vuoto dedicato con azzeramento dei filtri.
  await search.fill(`${tag} inesistente`);
  const empty = page.locator('[data-filter-empty]');
  await expect(empty).toContainText('Nessun set corrisponde ai filtri');
  await expect(page.locator('[data-set-list] > [data-set-id]')).toHaveCount(0);
  await empty.locator('[data-clear-filters]').click();
  await expect(search).toHaveValue('');
  await expect(count).toHaveText(`${total} set`);
  await expect.poll(async () => (await visibleSets(page)).length).toBe(total);
  await expect(page.locator('[data-set-filters]')).toHaveAttribute('data-filtering', 'false');
});

test('filtra per colore con tolleranza di somiglianza', async ({ page, request }) => {
  const tag = `colore${Date.now().toString(36)}`;
  const alfa = await createTemporarySet(request, `${tag} giallo`, '#F2C200');
  const beta = await createTemporarySet(request, `${tag} blu`, '#2D6FD6');

  await page.goto('/#/anagrafica');
  // Il testo limita l'elenco ai set del test; il colore agisce in aggiunta al testo.
  await page.locator('[data-set-search]').fill(tag);
  await expect.poll(() => visibleSets(page)).toEqual([alfa.id, beta.id]);

  const group = page.locator('[data-color-filter]');
  const picker = page.locator('[data-set-color-filter]');
  const tolerance = page.locator('[data-set-color-tolerance]');
  await expect(group).toHaveAttribute('data-active', 'false');
  await expect(page.locator('[data-set-color-filter-value]')).toHaveText('Qualsiasi');
  await expect(tolerance).toBeDisabled();

  // Un giallo vicino (non identico) trova il set giallo con la tolleranza predefinita.
  await picker.fill('#ffd21a');
  await expect(group).toHaveAttribute('data-active', 'true');
  await expect(page.locator('[data-set-color-filter-value]')).toHaveText('#FFD21A');
  await expect(tolerance).toHaveValue('20');
  await expect(page.locator('[data-set-color-tolerance-label]')).toHaveText('Simile');
  await expect.poll(() => visibleSets(page)).toEqual([alfa.id]);

  // Un colore lontano da entrambi non trova nulla.
  await picker.fill('#7b1fa2');
  await expect(page.locator('[data-filter-empty]')).toBeVisible();

  // Un verde lime e fuori dalla tolleranza predefinita, ma la tolleranza ampia include il giallo.
  await picker.fill('#9bc53d');
  await expect(page.locator('[data-filter-empty]')).toBeVisible();
  await tolerance.fill('50');
  await expect(page.locator('[data-set-color-tolerance-label]')).toHaveText('Ampia');
  await expect.poll(() => visibleSets(page)).toEqual([alfa.id]);

  // Le scorciatoie riportano i colori dei set e filtrano sul colore esatto.
  await tolerance.fill('5');
  await page.locator('[data-color-presets] [data-color-preset="#2D6FD6"]').click();
  await expect(page.locator('[data-color-presets] [data-color-preset="#2D6FD6"]')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => visibleSets(page)).toEqual([beta.id]);

  // "Azzera" disattiva solo il filtro colore e ripristina la tolleranza predefinita.
  await page.locator('[data-set-color-reset]').click();
  await expect(group).toHaveAttribute('data-active', 'false');
  await expect(tolerance).toHaveValue('20');
  await expect(page.locator('[data-set-search]')).toHaveValue(tag);
  await expect.poll(() => visibleSets(page)).toEqual([alfa.id, beta.id]);
});
