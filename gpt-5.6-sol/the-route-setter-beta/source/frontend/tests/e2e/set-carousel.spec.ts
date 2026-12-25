import { expect, test, type Page } from '@playwright/test';
import { boxGlb } from './support/glbFixtures';
import {
  createTemporarySet, deleteTemporarySets, uploadHoldViaApi, waitForCollidersReady,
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
  expect(pageErrors.get(page), 'Nessuna eccezione JavaScript nel carosello').toEqual([]);
});

/** Tipologie assegnate alle prese del set del test, nell'ordine di caricamento. */
const TYPES = [
  ['tacca', 'Tacca (crimp)'], ['svaso', 'Svaso (sloper)'], ['volume', 'Volume'],
  ['pinza', 'Pinza (pinch)'], ['lista', 'Lista / regletta (edge)'], ['buco', 'Buco / tasca (pocket)'],
] as const;

test('mostra le miniature del backend in un carosello scorrevole che apre il dettaglio della presa', async ({ page, request }) => {
  const tag = `carosello${Date.now().toString(36)}`;
  const set = await createTemporarySet(request, tag, '#2FA84F', 'Set con abbastanza prese da scorrere');
  for (const [index, [type]] of TYPES.entries()) {
    const model = boxGlb({ fileName: `blocco-${index + 1}.glb`, color: '#2FA84F', widthMm: 60 + index * 10, heightMm: 50, depthMm: 30 });
    await uploadHoldViaApi(request, set.id, model, { type, anchoring: 'viti', name: `Blocco ${index + 1}`, preview: true });
  }
  await waitForCollidersReady(request, set.id);

  await page.goto('/#/anagrafica');
  // Il filtro testuale porta il set in cima all'elenco: le prese si caricano quando la sezione e visibile.
  await page.locator('[data-set-search]').fill(tag);
  const section = page.locator(`[data-set-list] [data-set-id="${set.id}"]`);
  await expect(section).toBeVisible();
  await expect(section.locator('[data-open-set]')).toHaveText(set.name);
  await expect(section.locator('[data-set-hold-count]')).toHaveText('6 di 6 disponibili');
  // La sezione porta il colore del set (bordo e sfondo del carosello).
  expect(await section.evaluate((element: HTMLElement) => element.style.getPropertyValue('--set-color'))).toBe('#2FA84F');

  const carousel = section.locator('[data-hold-carousel]');
  const cards = carousel.locator('[data-carousel-hold]');
  await expect(cards).toHaveCount(6);
  await expect(cards.locator('.carousel-card-name')).toHaveText(TYPES.map((_, index) => `Blocco ${index + 1}`));
  await expect(cards.locator('[data-hold-type]')).toHaveText(TYPES.map(([, label]) => label));
  await expect(carousel.locator('[data-carousel-open-set]')).toHaveAttribute('href', `#/anagrafica/${set.id}`);

  // Miniature servite dal backend (anteprime salvate con le prese), caricate davvero.
  const images = carousel.locator('img[data-hold-preview]');
  await expect(images).toHaveCount(6);
  for (const [index, image] of (await images.all()).entries()) {
    await expect(image).toHaveAttribute('src', `/api/hold-sets/${set.id}/holds/Hold${index + 1}/preview`);
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
  }
  await carousel.locator('[data-carousel-track]').evaluate((track: HTMLElement) => { track.scrollLeft = 0; });

  // Frecce: compaiono con il contenuto in overflow e scorrono la traccia.
  const track = carousel.locator('[data-carousel-track]');
  const previous = carousel.locator('[data-carousel-prev]');
  const next = carousel.locator('[data-carousel-next]');
  await expect(carousel).toHaveAttribute('data-overflow', 'true');
  await expect(next).toBeVisible();
  await expect(next).toBeEnabled();
  await expect(previous).toBeDisabled();
  await next.click();
  await expect.poll(() => track.evaluate((element: HTMLElement) => element.scrollLeft)).toBeGreaterThan(100);
  await expect(previous).toBeEnabled();
  await previous.click();
  await expect.poll(() => track.evaluate((element: HTMLElement) => element.scrollLeft)).toBeLessThan(3);
  await expect(previous).toBeDisabled();

  // Il clic su una miniatura apre il modale con i dati anagrafici della presa.
  await cards.nth(2).click();
  const dialog = page.locator('[data-details-dialog]');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-details-title]')).toHaveText('Blocco 3');
  await expect(dialog.locator('[data-details-set]')).toHaveText(set.name);
  await expect(dialog.locator('[data-details-type]')).toHaveText('Volume');
  await expect(dialog.locator('[data-details-anchoring]')).toHaveText('Viti');
  await expect(dialog.locator('[data-details-canvas]')).toBeVisible({ timeout: 60_000 });
  await expect(dialog.locator('[data-measure-width]')).toHaveAttribute('data-value-mm', '80.0');
  await dialog.locator('[data-close-details]').click();
  await expect(dialog).toBeHidden();
  await expect(dialog.locator('[data-details-canvas]')).toHaveCount(0);
});

test('un set vuoto mostra nel carosello l’invito ad aggiungere prese', async ({ page, request }) => {
  const tag = `vuoto${Date.now().toString(36)}`;
  const set = await createTemporarySet(request, tag);
  await page.goto('/#/anagrafica');
  await page.locator('[data-set-search]').fill(tag);
  const section = page.locator(`[data-set-list] [data-set-id="${set.id}"]`);
  await expect(section.locator('[data-carousel-empty]')).toContainText('Nessuna presa nel set');
  await expect(section.locator('[data-carousel-hold]')).toHaveCount(0);
  await section.locator('[data-carousel-add-hold]').click();
  await expect(page.locator('[data-view="set-detail"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(`#/anagrafica/${set.id}`);
});
