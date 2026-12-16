import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { BASE_SET_ID } from './holdSets';

/** Prefisso delle descrizioni dei set creati dai test: solo questi vengono ripuliti. */
export const TEMPORARY_SET_PREFIX = 'E2E temporaneo';

/** Set restituito dalle API `api/hold-sets`. */
export interface HoldSetDto {
  readonly id: string;
  readonly description: string;
  readonly color: string;
  readonly holdCount: number;
  readonly createdAt: string;
}

/** Descrizione univoca per un set temporaneo, riconoscibile dalla pulizia. */
export function temporaryDescription(label: string): string {
  return `${TEMPORARY_SET_PREFIX} ${label} ${Date.now().toString(36)}`;
}

/** Crea un set temporaneo tramite API. */
export async function createTemporarySet(request: APIRequestContext, label: string, color = '#3366CC'): Promise<HoldSetDto> {
  const response = await request.post('/api/hold-sets', { data: { description: temporaryDescription(label), color } });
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
 * Elimina i set creati dai test (descrizione con prefisso temporaneo), lasciando intatto il set di
 * base: mantiene i test indipendenti dall'ordine anche dopo un'esecuzione interrotta.
 */
export async function deleteTemporarySets(request: APIRequestContext): Promise<void> {
  for (const set of await listSets(request)) {
    if (set.id === BASE_SET_ID || !set.description.startsWith(TEMPORARY_SET_PREFIX)) continue;
    const response = await request.delete(`/api/hold-sets/${set.id}`);
    expect([204, 404]).toContain(response.status());
  }
}

/** Percorso assoluto di un file della radice dell'applicazione (es. `holds/Hold3/hold3.glb`). */
export function appFile(relative: string): string {
  const url = new URL(`../../../../../${relative}`, import.meta.url);
  return decodeURIComponent(url.pathname).replace(/^\/([A-Za-z]:)/, '$1');
}

/** GLB reali usati dagli upload dei test, con il nome che l'interfaccia mostra. */
export const UPLOAD_MODELS = {
  hold3: appFile('holds/Hold3/hold3.glb'),
  hold7: appFile('holds/Hold7/hold7.glb'),
} as const;

/** Carica GLB dal dettaglio set tramite il selettore file e attende collider pronti per tutte le prese. */
export async function uploadThroughDetail(page: Page, setId: string, files: readonly string[]): Promise<void> {
  await page.goto(`/#/anagrafica/${setId}`);
  await expect(page.locator('[data-view="set-detail"] [data-upload-input]')).toBeEnabled();
  await page.locator('[data-upload-input]').setInputFiles([...files]);
  await expect(page.locator('[data-upload-progress-text]')).toContainText('Caricamento completato', { timeout: 120_000 });
  await expect(page.locator('[data-hold-grid] [data-collider-state]:not([data-state="ready"])')).toHaveCount(0, { timeout: 120_000 });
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
