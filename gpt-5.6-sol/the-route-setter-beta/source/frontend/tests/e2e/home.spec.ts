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

test('la home offre vie, anagrafica set e tracciatura e permette di tornare indietro', async ({ page }) => {
  await page.goto('/');
  const home = page.locator('[data-view="home"]');
  await expect(home).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-route', 'home');
  expect(await currentHash(page)).toBe('#/');
  await expect(home.getByRole('heading', { name: 'Cosa vuoi fare?' })).toBeVisible();
  await expect(home.locator('[data-home-registry]')).toHaveAttribute('href', '#/anagrafica');
  await expect(home.locator('[data-home-registry]')).toContainText('Anagrafica set prese');
  await expect(home.locator('[data-home-tracing]')).toHaveAttribute('href', '#/tracciatura');
  await expect(home.locator('[data-home-tracing]')).toContainText('Tracciatura');
  await expect(home.locator('[data-home-new-route]')).toHaveAttribute('href', '#/nuova-via');
  await expect(home.locator('[data-home-new-route]')).toContainText('Nuova via');
  await expect(home.locator('[data-home-routes]')).toHaveAttribute('href', '#/zone');
  await expect(home.locator('[data-home-routes]')).toContainText('Anagrafica vie');
  // La home non avvia la scena 3D: nessun canvas e nessuna richiesta di parete o prese.
  await expect(page.locator('canvas')).toHaveCount(0);

  await home.locator('[data-home-registry]').click();
  await expect(page.locator('[data-view="registry"]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-route', 'registry');
  expect(await currentHash(page)).toBe('#/anagrafica');

  await page.locator('[data-nav-home]').click();
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  await page.locator('[data-home-tracing]').click();
  await expect(page.locator('[data-view="tracing-picker"]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-route', 'tracing-picker');
  expect(await currentHash(page)).toBe('#/tracciatura');

  // Avanti/indietro del browser riallineano la vista all'hash.
  await page.goBack();
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  await page.goForward();
  await expect(page.locator('[data-view="tracing-picker"]')).toBeVisible();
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
