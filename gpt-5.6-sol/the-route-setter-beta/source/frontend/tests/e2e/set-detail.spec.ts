import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  appFile, averageOpaqueColor, createTemporarySet, deleteTemporarySets, PNG_SIGNATURE, UPLOAD_MODELS, uploadThroughDetail,
  type HoldSetDto,
} from './support/setFixtures';

interface UploadedHold {
  readonly id: string;
  readonly name: string;
  readonly previewUrl: string | null;
  readonly modelUrl: string;
  readonly colliderStatus: string;
}

const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
});
test.afterEach(async ({ page, request }) => {
  await deleteTemporarySets(request);
  expect(pageErrors.get(page), 'Nessuna eccezione JavaScript nel dettaglio set').toEqual([]);
});

/** Prese del set lette dal backend. */
async function setHolds(request: APIRequestContext, setId: string): Promise<UploadedHold[]> {
  const response = await request.get(`/api/hold-sets/${setId}/holds`);
  expect(response.ok()).toBe(true);
  return await response.json() as UploadedHold[];
}

/** Scarica l'anteprima dal backend verificando tipo e firma PNG; restituisce i byte. */
async function fetchPreview(request: APIRequestContext, url: string): Promise<number[]> {
  const response = await request.get(url);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('image/png');
  const bytes = Array.from(new Uint8Array(await response.body()));
  expect(bytes.slice(0, 8)).toEqual(PNG_SIGNATURE);
  return bytes;
}

test('carica GLB reali, scarta i file non validi e mostra miniature, collider e dettagli 3D', async ({ page, request }) => {
  const set = await createTemporarySet(request, 'upload', '#D62D2D');
  await page.goto(`/#/anagrafica/${set.id}`);
  const detail = page.locator('[data-view="set-detail"]');
  await expect(detail.locator('[data-empty-state]')).toBeVisible();

  const uploads: string[] = [];
  page.on('request', (sent) => {
    if (sent.method() === 'POST' && new URL(sent.url()).pathname === `/api/hold-sets/${set.id}/holds`) uploads.push(sent.url());
  });
  // Due GLB reali e un file non GLB: il terzo viene scartato dal client senza raggiungere il backend.
  await detail.locator('[data-upload-input]').setInputFiles([UPLOAD_MODELS.hold3, appFile('holds/Hold1/PREV_hold1.png'), UPLOAD_MODELS.hold7]);
  await expect(detail.locator('[data-upload-progress-text]')).toHaveText('Caricamento completato: 2 di 3 file caricati.', { timeout: 120_000 });
  const report = detail.locator('[data-upload-report] li');
  await expect(report).toHaveCount(3);
  await expect(detail.locator('[data-upload-report] li[data-upload-result="ok"]')).toHaveText(['hold3.glb — caricato', 'hold7.glb — caricato']);
  await expect(detail.locator('[data-upload-report] li[data-upload-result="error"]'))
    .toHaveText('PREV_hold1.png — scartato, estensione non supportata: serve un file .glb');
  await expect(detail.locator('[data-page-notice]')).toHaveText('Caricate 2 prese su 3. Controlla il riepilogo per i file non caricati.');
  await expect(detail.locator('[data-page-notice]')).toHaveAttribute('data-tone', 'error');
  expect(uploads).toHaveLength(2);

  // Griglia: una card per presa, con il nome del file, la miniatura e il collider che arriva a pronto.
  const tiles = detail.locator('[data-hold-grid] [data-hold-id]');
  await expect(tiles).toHaveCount(2);
  await expect(tiles.locator('h3')).toHaveText(['hold3', 'hold7']);
  for (const id of ['Hold1', 'Hold2']) {
    await expect(detail.locator(`[data-hold-id="${id}"] [data-collider-state]`)).toHaveAttribute('data-state', 'ready', { timeout: 120_000 });
    await expect(detail.locator(`[data-hold-id="${id}"] [data-collider-state]`)).toHaveText('Pronto');
  }
  await expect(detail.locator('[data-poll-indicator]')).toBeHidden();
  await expect(detail.locator('[data-set-meta]')).toHaveText('2 prese · colore #D62D2D');

  const images = detail.locator('img[data-hold-preview]');
  await expect(images).toHaveCount(2);
  await expect(detail.getByAltText('Anteprima hold3')).toBeVisible();
  for (const image of await images.all()) {
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth)).toBe(512);
  }
  // Miniature generate nel browser, salvate dal backend e servite come PNG.
  const holds = await setHolds(request, set.id);
  expect(holds.map(hold => [hold.id, hold.name, hold.colliderStatus])).toEqual([['Hold1', 'hold3', 'Ready'], ['Hold2', 'hold7', 'Ready']]);
  for (const hold of holds) {
    expect(hold.previewUrl).toBe(`/api/hold-sets/${set.id}/holds/${hold.id}/preview`);
    await fetchPreview(request, hold.previewUrl!);
  }
  // La miniatura usa il colore del set (rosso dominante).
  const [red, green, blue] = await averageOpaqueColor(page, '[data-hold-id="Hold1"] img[data-hold-preview]');
  expect(red).toBeGreaterThan(green + 40);
  expect(red).toBeGreaterThan(blue + 40);

  // Modale 3D della presa con canvas WebGL, chiusura che rilascia il canvas.
  await detail.locator('[data-hold-id="Hold1"] [data-details]').click();
  const dialog = page.locator('[data-details-dialog]');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Dettagli hold3' })).toBeVisible();
  await expect(dialog.locator('[data-details-canvas]')).toBeVisible({ timeout: 60_000 });
  await dialog.locator('[data-close-details]').click();
  await expect(dialog).toBeHidden();
  await expect(dialog.locator('[data-details-canvas]')).toHaveCount(0);

  // Eliminazione di una presa con conferma: sparisce da griglia, contatore e backend.
  await detail.locator('[data-hold-id="Hold1"] [data-delete-hold]').click();
  const confirm = page.locator('dialog[data-confirm-dialog]');
  await expect(confirm).toContainText('La presa "hold3" verrà rimossa dal set');
  await confirm.locator('[data-confirm-accept]').click();
  await expect(detail.locator('[data-hold-id="Hold1"]')).toHaveCount(0);
  await expect(tiles).toHaveCount(1);
  await expect(detail.locator('[data-page-notice]')).toHaveText('Presa "hold3" eliminata.');
  await expect(detail.locator('[data-set-meta]')).toHaveText('1 presa · colore #D62D2D');
  expect((await setHolds(request, set.id)).map(hold => hold.id)).toEqual(['Hold2']);
  expect((await request.get(`/api/hold-sets/${set.id}/holds/Hold1/preview`)).status()).toBe(404);
  expect(((await (await request.get(`/api/hold-sets/${set.id}`)).json()) as HoldSetDto).holdCount).toBe(1);
});

test('il cambio colore rigenera le anteprime salvate e quelle mostrate', async ({ page, request }) => {
  const set = await createTemporarySet(request, 'colore', '#D62D2D');
  await uploadThroughDetail(page, set.id, [UPLOAD_MODELS.hold3, UPLOAD_MODELS.hold7]);
  const detail = page.locator('[data-view="set-detail"]');
  const holds = await setHolds(request, set.id);
  const before = await Promise.all(holds.map(hold => fetchPreview(request, hold.previewUrl!)));
  const [red] = await averageOpaqueColor(page, '[data-hold-id="Hold1"] img[data-hold-preview]');
  expect(red).toBeGreaterThan(120);

  await detail.locator('[data-edit-set]').click();
  const form = page.locator('dialog[data-set-form-dialog]');
  await expect(form.locator('[data-set-form-hint]')).toHaveText('Cambiando colore verranno rigenerate le anteprime di 2 prese.');
  await form.locator('[data-set-color]').fill('#2d6fd6');
  await form.locator('[data-set-form-submit]').click();
  await expect(detail.locator('[data-page-notice]')).toHaveText('Set aggiornato. Anteprime aggiornate: 2 di 2.', { timeout: 120_000 });
  await expect(detail.locator('[data-page-notice]')).toHaveAttribute('data-tone', 'success');
  await expect(detail.locator('[data-set-meta]')).toHaveText('2 prese · colore #2D6FD6');
  await expect(detail.locator('#page-title [data-swatch-color]')).toHaveAttribute('data-swatch-color', '#2D6FD6');

  // Le anteprime servite dal backend sono cambiate.
  const after = await Promise.all(holds.map(hold => fetchPreview(request, hold.previewUrl!)));
  for (const [index, bytes] of after.entries()) expect(bytes).not.toEqual(before[index]);
  // Le immagini mostrate vengono ricaricate (nessuna miniatura in cache) e sono ora blu.
  await expect(detail.locator('img[data-hold-preview]').first()).toHaveAttribute('src', /\/preview\?v=\d+$/);
  const [newRed, newGreen, newBlue] = await averageOpaqueColor(page, '[data-hold-id="Hold1"] img[data-hold-preview]');
  expect(newBlue).toBeGreaterThan(newRed + 40);
  expect(newBlue).toBeGreaterThan(newGreen);

  // Anche riaprendo la pagina (senza parametro di versione) l'anteprima mostrata e quella nuova.
  await page.reload();
  await expect(detail.locator('img[data-hold-preview]').first()).toHaveAttribute('src', holds[0].previewUrl!);
  const [reloadedRed, , reloadedBlue] = await averageOpaqueColor(page, '[data-hold-id="Hold1"] img[data-hold-preview]');
  expect(reloadedBlue).toBeGreaterThan(reloadedRed + 40);
});
