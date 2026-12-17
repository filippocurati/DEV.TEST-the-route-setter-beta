import { expect, test, type Page } from '@playwright/test';
import {
  attachedHold,
  createRouteApi,
  createZoneApi,
  editorUrl,
  openRouteEditor,
  putRevisionContentApi,
  sceneState,
  serveModelOfOtherHold,
  uniqueName,
  waitEditorReady,
} from './support/routeFixtures';

const MISMATCH = 'Il modello grafico della presa Hold1 non corrisponde alla sua geometria fisica (collider): '
  + 'la presa non viene usata. Ricarica la pagina; se il problema persiste riavvia il server.';

const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(({ page }) => {
  expect(pageErrors.get(page) ?? [], 'Nessuna eccezione JavaScript non gestita').toEqual([]);
});

test('un GLB che non corrisponde al collider non entra in scena e torna nel catalogo con un messaggio', async ({ page }) => {
  await serveModelOfOtherHold(page, 'Hold1', 'Hold2');
  await openRouteEditor(page);
  await waitEditorReady(page);
  const card = page.locator('[data-hold-id="Hold1"]');
  await card.getByRole('button', { name: 'Utilizza' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText(MISMATCH, { timeout: 120_000 });
  const state = await sceneState(page);
  expect(state.holdInstanceIds).toEqual([]);
  expect(state.rigidBodyCount).toBe(1);
  // La presa resta disponibile nel catalogo; una presa coerente si aggiunge normalmente.
  await expect(card.getByRole('button', { name: 'Utilizza' })).toBeVisible();
  await page.locator('[data-hold-id="Hold2"]').getByRole('button', { name: 'Utilizza' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Hold2 aggiunta alla scena.', { timeout: 120_000 });
  expect((await sceneState(page)).holdInstanceIds).toEqual(['Hold2']);
});

test('nel ripristino della via la presa con GLB non corrispondente e saltata e segnalata', async ({ page }) => {
  const zone = await createZoneApi(page.request, uniqueName('Zona Modello Diverso'));
  const route = await createRouteApi(page.request, zone.id, uniqueName('Via Modello Diverso'));
  await putRevisionContentApi(page.request, route.id, 1, [attachedHold('Hold1'), attachedHold('Hold2', [0.5, 1.5, 0.6])]);
  await serveModelOfOtherHold(page, 'Hold1', 'Hold2');
  await page.goto(editorUrl(route.id));
  await waitEditorReady(page);
  expect((await sceneState(page)).holdInstanceIds).toEqual(['Hold2']);
  const notice = page.locator('[data-route-notice]');
  await expect(notice).toHaveAttribute('data-notice-key', 'skipped');
  await expect(notice.locator('li')).toHaveText(['Hold1']);
  await expect(page.locator('[data-catalog-feedback]')).toHaveText(MISMATCH);
});
