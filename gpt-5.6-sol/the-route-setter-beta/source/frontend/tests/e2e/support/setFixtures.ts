import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import type { GlbFile } from './glbFixtures';
import { BASE_SET_ID, holdSetsFixtureDirectory } from './holdSets';
import { fileSystem } from './nodeFs';

/** Prefisso dei nomi dei set creati dai test: solo questi vengono ripuliti. */
export const TEMPORARY_SET_PREFIX = 'E2E temporaneo';

/** Set restituito dalle API `api/hold-sets`. */
export interface HoldSetDto {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly color: string;
  readonly holdCount: number;
  readonly createdAt: string;
}

/** Presa di un set restituita dal manifest `api/hold-sets/{setId}/holds`. */
export interface HoldDto {
  readonly id: string;
  readonly name: string;
  readonly type: string | null;
  readonly anchoring: string | null;
  readonly color: string | null;
  readonly previewUrl: string | null;
  readonly modelUrl: string;
  readonly colliderUrl: string | null;
  readonly colliderStatus: string;
}

/** Nome univoco per un set temporaneo, riconoscibile dalla pulizia (al massimo 80 caratteri). */
export function temporaryName(label: string): string {
  return `${TEMPORARY_SET_PREFIX} ${label} ${Date.now().toString(36)}`.slice(0, 80);
}

/** Crea un set temporaneo tramite API, con descrizione facoltativa. */
export async function createTemporarySet(
  request: APIRequestContext, label: string, color = '#3366CC', description = '',
): Promise<HoldSetDto> {
  const response = await request.post('/api/hold-sets', { data: { name: temporaryName(label), description, color } });
  expect(response.status()).toBe(201);
  return await response.json() as HoldSetDto;
}

/** Elenca i set esistenti. */
export async function listSets(request: APIRequestContext): Promise<HoldSetDto[]> {
  const response = await request.get('/api/hold-sets');
  expect(response.ok()).toBe(true);
  return await response.json() as HoldSetDto[];
}

/**
 * Elimina i set creati dai test (nome con prefisso temporaneo), lasciando intatto il set di base:
 * mantiene i test indipendenti dall'ordine anche dopo un'esecuzione interrotta.
 */
export async function deleteTemporarySets(request: APIRequestContext): Promise<void> {
  for (const set of await listSets(request)) {
    if (set.id === BASE_SET_ID || !set.name.startsWith(TEMPORARY_SET_PREFIX)) continue;
    const response = await request.delete(`/api/hold-sets/${set.id}`);
    // 409: il set e ancora usato da una via lasciata da un test interrotto.
    expect([204, 404, 409]).toContain(response.status());
  }
}

/** Prese del set lette dal backend. */
export async function setHolds(request: APIRequestContext, setId: string): Promise<HoldDto[]> {
  const response = await request.get(`/api/hold-sets/${setId}/holds`);
  expect(response.ok()).toBe(true);
  return await response.json() as HoldDto[];
}

/** Percorso assoluto di un file della radice dell'applicazione (es. `holds/Hold3/hold3.glb`). */
export function appFile(relative: string): string {
  const url = new URL(`../../../../../${relative}`, import.meta.url);
  return decodeURIComponent(url.pathname).replace(/^\/([A-Za-z]:)/, '$1');
}

/** Anteprima PNG reale usata dagli upload via API (il contenuto non deve rappresentare il modello). */
export const PREVIEW_PNG = appFile('holds/Hold1/PREV_hold1.png');

/** Dati anagrafici di un upload via API. */
export interface HoldUploadDetails {
  readonly type: string;
  readonly anchoring: string;
  readonly name?: string;
  readonly color?: string;
  /** Allega {@link PREVIEW_PNG} come anteprima. */
  readonly preview?: boolean;
}

/** Carica una presa nel set con la stessa richiesta multipart del dialog "Aggiungi presa". */
export async function uploadHoldViaApi(
  request: APIRequestContext, setId: string, model: GlbFile, details: HoldUploadDetails,
): Promise<HoldDto> {
  const multipart: Record<string, string | { name: string; mimeType: string; buffer: never }> = {
    model: { name: model.name, mimeType: model.mimeType, buffer: model.buffer as never },
    type: details.type,
    anchoring: details.anchoring,
  };
  if (details.name) multipart.name = details.name;
  if (details.color) multipart.color = details.color;
  if (details.preview) {
    multipart.preview = { name: 'anteprima.png', mimeType: 'image/png', buffer: fileSystem.readFileSync(PREVIEW_PNG) as never };
  }
  const response = await request.post(`/api/hold-sets/${setId}/holds`, { multipart });
  expect(response.status(), await response.text()).toBe(201);
  return await response.json() as HoldDto;
}

/** Attende che il backend abbia generato i collider di tutte le prese del set. */
export async function waitForCollidersReady(request: APIRequestContext, setId: string): Promise<void> {
  await expect.poll(async () => {
    const response = await request.get(`/api/hold-sets/${setId}/holds/status`);
    const states = await response.json() as Array<{ colliderStatus: string }>;
    return states.every(state => state.colliderStatus === 'Ready');
  }, { timeout: 120_000 }).toBe(true);
}

/** Opzioni del caricamento tramite il dialog "Aggiungi presa". */
export interface DialogUploadOptions {
  readonly type: string;
  readonly anchoring: string;
  /** Nome da scrivere al posto di quello proposto dal file. */
  readonly name?: string;
  /** Conferma l'avviso se il colore si discosta dal set (predefinito: true). */
  readonly acceptColorWarning?: boolean;
}

/**
 * Carica una presa dal dettaglio del set con il dialog "Aggiungi presa" (analisi nel browser,
 * anteprima generata, anagrafica) e attende collider pronti per tutte le prese del set.
 */
export async function addHoldThroughDialog(page: Page, setId: string, file: GlbFile | string, options: DialogUploadOptions): Promise<void> {
  if (!page.url().endsWith(`#/anagrafica/${setId}`)) await page.goto(`/#/anagrafica/${setId}`);
  const detail = page.locator('[data-view="set-detail"]');
  await detail.locator('[data-add-hold]').click();
  const dialog = page.locator('dialog[data-add-hold-dialog]');
  await expect(dialog).toBeVisible();
  await dialog.locator('[data-add-hold-file]').setInputFiles(file as never);
  await expect(dialog.locator('[data-add-hold-color]')).not.toHaveAttribute('data-match', /^(empty|pending)$/, { timeout: 60_000 });
  if (options.name !== undefined) await dialog.locator('[data-add-hold-name]').fill(options.name);
  await dialog.locator('[data-add-hold-type]').selectOption(options.type);
  await dialog.locator('[data-add-hold-anchoring]').selectOption(options.anchoring);
  const different = await dialog.locator('[data-add-hold-color]').getAttribute('data-match') === 'different';
  await dialog.locator('[data-add-hold-submit]').click();
  if (different) {
    const confirm = page.locator('dialog[data-confirm-dialog]');
    await confirm.locator(options.acceptColorWarning === false ? '[data-confirm-cancel]' : '[data-confirm-accept]').click();
    if (options.acceptColorWarning === false) return;
  }
  await expect(dialog).toHaveCount(0, { timeout: 120_000 });
  await expect(detail.locator('[data-hold-grid] [data-collider-state]:not([data-state="ready"])')).toHaveCount(0, { timeout: 120_000 });
}

/** Anagrafica salvata su disco dal backend (`hold-sets/<setId>/holds/<holdId>/hold.json`). */
export function readHoldJson(setId: string, holdId: string): Record<string, unknown> {
  return JSON.parse(fileSystem.readFileSync(holdFolder(setId, holdId) + '/hold.json', 'utf8')) as Record<string, unknown>;
}

/** File presenti su disco nella cartella della presa. */
export function holdFiles(setId: string, holdId: string): string[] {
  const folder = holdFolder(setId, holdId);
  return fileSystem.existsSync(folder) ? fileSystem.readdirSync(folder).sort() : [];
}

/** Cartella della presa nella fixture E2E passata al backend. */
function holdFolder(setId: string, holdId: string): string {
  return `${holdSetsFixtureDirectory('e2e')}/${setId}/holds/${holdId}`;
}

/** Firma degli 8 byte iniziali di ogni PNG. */
export const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Media RGB dei pixel opachi di un'immagine del DOM, per confrontare il colore dominante. */
export async function averageOpaqueColor(page: Page, selector: string): Promise<[number, number, number]> {
  return page.locator(selector).evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let red = 0;
    let green = 0;
    let blue = 0;
    let count = 0;
    for (let index = 0; index < data.length; index += 4) {
      if (data[index + 3] < 200) continue;
      red += data[index];
      green += data[index + 1];
      blue += data[index + 2];
      count += 1;
    }
    if (count === 0) throw new Error('Immagine priva di pixel opachi.');
    return [red / count, green / count, blue / count] as [number, number, number];
  });
}

/**
 * Media RGB dei pixel accesi e saturi (canale massimo oltre 70, scarto tra i canali di almeno 40) di
 * uno screenshot dell'elemento: misura il colore con cui un canvas WebGL mostra il modello,
 * escludendo lo sfondo scuro della scena e i testi grigi sovrapposti.
 */
export async function averageScreenshotColor(page: Page, element: Locator): Promise<[number, number, number]> {
  const png = await element.screenshot();
  const base64 = (png as unknown as { toString(encoding: 'base64'): string }).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let red = 0;
    let green = 0;
    let blue = 0;
    let count = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      const max = Math.max(pixels[index], pixels[index + 1], pixels[index + 2]);
      if (max < 70 || max - Math.min(pixels[index], pixels[index + 1], pixels[index + 2]) < 40) continue;
      red += pixels[index];
      green += pixels[index + 1];
      blue += pixels[index + 2];
      count += 1;
    }
    if (count === 0) throw new Error('Nessun pixel colorato nello screenshot.');
    return [red / count, green / count, blue / count] as [number, number, number];
  }, base64);
}
