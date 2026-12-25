import { expect, test, type Page } from '@playwright/test';

const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
});
test.afterEach(({ page }) => {
  expect(pageErrors.get(page), 'Nessuna eccezione JavaScript durante la navigazione').toEqual([]);
});

/** Hash corrente della pagina. */
function currentHash(page: Page): Promise<string> {
  return page.evaluate(() => window.location.hash);
}

test('la home offre solo magazzino prese e tracciatura e permette di tornare indietro', async ({ page }) => {
  await page.goto('/');
  const home = page.locator('[data-view="home"]');
  await expect(home).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-route', 'home');
  expect(await currentHash(page)).toBe('#/');
  await expect(home.getByRole('heading', { name: 'Cosa vuoi fare?' })).toBeVisible();
  const registry = home.getByRole('link', { name: 'Magazzino prese' });
  const tracing = home.getByRole('link', { name: 'Tracciatura' });
  await expect(home.locator('[data-home-choice]')).toHaveCount(2);
  await expect(registry).toHaveAttribute('href', '#/anagrafica');
  await expect(tracing).toHaveAttribute('href', '#/zone');
  // Ogni scheda ha il proprio logo e nessun pulsante: si clicca l'intera scheda.
  await expect(home.locator('[data-home-choice] svg')).toHaveCount(2);
  await expect(home.getByRole('button')).toHaveCount(0);

  // Il passaggio del mouse evidenzia la scheda puntata e attenua l'altra.
  const border = (card: typeof registry) => card.evaluate((element) => getComputedStyle(element).borderTopColor);
  const idle = await border(tracing);
  expect(await border(registry)).toBe(idle);
  await tracing.hover();
  await expect.poll(() => border(tracing)).toBe('rgb(111, 183, 214)');
  await expect.poll(() => registry.evaluate((element) => getComputedStyle(element).opacity)).toBe('0.6');
  expect(await border(registry)).toBe(idle);
  await registry.hover();
  await expect.poll(() => border(registry)).toBe('rgb(230, 162, 92)');
  await expect.poll(() => border(tracing)).toBe(idle);
  // La home non avvia la scena 3D: nessun canvas e nessuna richiesta di parete o prese.
  await expect(page.locator('canvas')).toHaveCount(0);

  await registry.click({ position: { x: 12, y: 12 } });
  await expect(page.locator('[data-view="registry"]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-route', 'registry');
  expect(await currentHash(page)).toBe('#/anagrafica');

  await page.locator('[data-nav-home]').click();
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  await tracing.click();
  await expect(page.locator('[data-registry-view="zones"]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-route', 'zones');
  expect(await currentHash(page)).toBe('#/zone');

  // Avanti/indietro del browser riallineano la vista all'hash.
  await page.goBack();
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  await page.goForward();
  await expect(page.locator('[data-registry-view="zones"]')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});

for (const hash of ['#/sconosciuto', '#/anagrafica/Set_Non_Valido', '#/tracciatura/a/b']) {
  test(`un hash non riconosciuto (${hash}) porta alla home`, async ({ page }) => {
    await page.goto(`/${hash}`);
    await expect(page.locator('[data-view="home"]')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-route', 'home');
    await expect.poll(() => currentHash(page)).toBe('#/');
  });
}
