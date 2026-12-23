import { expect, test } from '@playwright/test';
import type { HoldManifest } from '../../src/api/holdApi';
import { holdsApi, holdsStatusApi, workspaceUrl } from './support/holdSets';

const CATALOG_SIZE = 10;

test('con molte prese le card mantengono la loro altezza e la lista scorre', async ({ page }) => {
  test.setTimeout(120_000);
  // Il catalogo reale ha poche prese: si duplica Hold1 per superare l'altezza della colonna.
  const toCatalog = (holds: readonly HoldManifest[]): HoldManifest[] => {
    const source = holds.find(hold => hold.id === 'Hold1')!;
    return Array.from({ length: CATALOG_SIZE }, (_, index) => ({ ...source, id: `Hold${index + 1}` }));
  };
  await page.route(`**${holdsApi()}`, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: toCatalog(await response.json() as HoldManifest[]) });
  });
  await page.route(`**${holdsStatusApi()}`, async route => {
    const response = await route.fetch();
    const states = await response.json() as HoldManifest[];
    await route.fulfill({ response, json: toCatalog(states).map(({ id, colliderStatus, colliderUrl }) => ({ id, colliderStatus, colliderUrl })) });
  });

  await page.goto(workspaceUrl());
  await expect(page.getByRole('status')).toHaveText('Parete pronta', { timeout: 60_000 });
  const cards = page.locator('.hold-card');
  await expect(cards).toHaveCount(CATALOG_SIZE);

  const layout = await page.locator('[data-catalog-list]').evaluate((list) => ({
    scrollable: list.scrollHeight > list.clientHeight,
    clippedCards: [...list.querySelectorAll<HTMLElement>('.hold-card')]
      .filter(card => card.scrollHeight > card.clientHeight + 1)
      .map(card => card.dataset.holdId),
  }));
  expect(layout.clippedCards).toEqual([]);
  expect(layout.scrollable).toBe(true);

  const last = cards.last().getByRole('button', { name: 'Utilizza' });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
});
