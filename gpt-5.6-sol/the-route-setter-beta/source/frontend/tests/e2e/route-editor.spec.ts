import { expect, test, type Page } from '@playwright/test';
import {
  addHoldFromCatalog,
  attachedHold,
  attachSelectedAtCenter,
  createRouteApi,
  createZoneApi,
  detachedHold,
  editorUrl,
  fetchRouteApi,
  putRevisionContentApi,
  revisionHoldsApi,
  sceneState,
  screenshot,
  setRevisionStatusApi,
  uniqueName,
  waitEditorReady,
} from './support/routeFixtures';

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

/**
 * Zona con una via montata (Hold2 in una posa fissa) e una via in corso da modificare.
 * Con `overlap` la via in corso contiene Hold2 nella stessa posa: compenetrazione con l'ombra.
 */
async function zoneWithMountedRoute(page: Page, options: { overlap?: boolean; holds?: Parameters<typeof putRevisionContentApi>[3] } = {}) {
  const zone = await createZoneApi(page.request, uniqueName('Zona Ombre'));
  const other = await createRouteApi(page.request, zone.id, uniqueName('Via Montata'));
  await putRevisionContentApi(page.request, other.id, 1, [attachedHold('Hold2')]);
  await setRevisionStatusApi(page.request, other.id, 1, 'Completata');
  await setRevisionStatusApi(page.request, other.id, 1, 'Montata');
  const current = await createRouteApi(page.request, zone.id, uniqueName('Via In Corso'));
  const holds = options.holds ?? (options.overlap ? [attachedHold('Hold2')] : []);
  if (holds.length > 0) await putRevisionContentApi(page.request, current.id, 1, holds);
  return { zone, other, current };
}

test('ombre delle altre vie: pulsante a due stati, preferenza ricordata, ombra rossa e contatore', async ({ page }) => {
  const { other, current } = await zoneWithMountedRoute(page, { overlap: true });
  await page.goto(editorUrl(current.id));
  await waitEditorReady(page);
  const toggle = page.getByRole('button', { name: 'Mostra altre vie' });
  const counter = page.locator('[data-ghost-conflicts]');

  // Ombre caricate ma nascoste di default; il contatore e visibile anche a ombre nascoste.
  let state = await sceneState(page);
  expect(state.ghostCount).toBe(1);
  expect(state.ghostRouteIds).toEqual([other.id]);
  expect(state.ghostVisible).toBe(false);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(counter).toHaveText('1 compenetrazione con altre vie');
  await expect(counter).toHaveAttribute('data-count', '1');
  expect(state.ghostConflicts).toEqual([
    { holdId: 'Hold2', ghostRouteId: other.id, ghostRouteName: other.name, ghostHoldId: 'Hold2' },
  ]);

  // Un clic le mostra e restano visibili senza tenere premuto; l'ombra in conflitto e rossa.
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  // Attivo il pulsante diventa verde, senza simboli prima della scritta.
  await expect(toggle).toHaveText('Mostra altre vie');
  expect(await toggle.evaluate((element) => [getComputedStyle(element).backgroundColor, getComputedStyle(element, '::before').content]))
    .toEqual(['rgb(74, 222, 128)', 'none']);
  await page.mouse.move(10, 10);
  await page.waitForTimeout(500);
  state = await sceneState(page);
  expect(state.ghostVisible).toBe(true);
  expect(state.ghostConflictObjectCount).toBe(1);
  expect(state.conflictHighlightedHoldIds).toEqual(['Hold2']);
  await screenshot(page, '10-editor-ombre');

  // La scelta e ricordata al ricaricamento.
  await page.reload();
  await waitEditorReady(page);
  await expect(page.getByRole('button', { name: 'Mostra altre vie' })).toHaveAttribute('aria-pressed', 'true');
  expect((await sceneState(page)).ghostVisible).toBe(true);
  await page.getByRole('button', { name: 'Mostra altre vie' }).click();
  await expect(page.getByRole('button', { name: 'Mostra altre vie' })).toHaveAttribute('aria-pressed', 'false');
  expect((await sceneState(page)).ghostVisible).toBe(false);
  await page.reload();
  await waitEditorReady(page);
  await expect(page.getByRole('button', { name: 'Mostra altre vie' })).toHaveAttribute('aria-pressed', 'false');
  expect((await sceneState(page)).ghostVisible).toBe(false);
  await expect(page.locator('[data-ghost-conflicts]')).toHaveText('1 compenetrazione con altre vie');
});

test('il passaggio a Completata e bloccato da una compenetrazione con un\'altra via', async ({ page }) => {
  const { other, current } = await zoneWithMountedRoute(page, { overlap: true });
  await page.goto(editorUrl(current.id));
  await waitEditorReady(page);
  expect((await sceneState(page)).ghostVisible).toBe(false);
  await page.getByRole('button', { name: 'Completa la via' }).click();
  const notice = page.locator('[data-route-notice]');
  await expect(notice).toBeVisible({ timeout: 60_000 });
  await expect(notice).toHaveAttribute('data-notice-key', 'complete-blocked');
  await expect(notice).toContainText('Impossibile completare la via');
  await expect(notice.locator('li')).toHaveText([`Hold2: compenetra Hold2 della via "${other.name}".`]);
  // Le ombre vengono attivate per mostrare il problema; la via resta in corso.
  await expect(page.getByRole('button', { name: 'Mostra altre vie' })).toHaveAttribute('aria-pressed', 'true');
  expect((await sceneState(page)).ghostVisible).toBe(true);
  expect((await sceneState(page)).ghostConflictObjectCount).toBe(1);
  await expect(page.locator('[data-revision-status]')).toHaveText('In corso');
  expect((await fetchRouteApi(page.request, current.id)).revisions[0].status).toBe('InCorso');
  await screenshot(page, '11-completamento-bloccato');
});

test('trascinare una presa sopra un\'ombra la rende rossa, avvisa al salvataggio e blocca il completamento', async ({ page }) => {
  test.setTimeout(360_000);
  await page.setViewportSize({ width: 1500, height: 950 });
  // Via montata con una presa piccola (Hold2, 9 cm) agganciata davvero alla parete dall'editor.
  const zone = await createZoneApi(page.request, uniqueName('Zona Trascinamento'));
  const other = await createRouteApi(page.request, zone.id, uniqueName('Via Piccola'));
  await page.goto(editorUrl(other.id));
  await waitEditorReady(page);
  await addHoldFromCatalog(page, 'Hold2');
  await attachSelectedAtCenter(page, 'Hold2');
  await page.getByRole('button', { name: 'Salva struttura via' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Via salvata.', { timeout: 60_000 });
  await setRevisionStatusApi(page.request, other.id, 1, 'Completata');
  await setRevisionStatusApi(page.request, other.id, 1, 'Montata');

  // Nuova via con una presa grande (Hold4, 38 cm) agganciata lontano dall'ombra: nessun conflitto.
  const current = await createRouteApi(page.request, zone.id, uniqueName('Via Grande'));
  await page.goto(editorUrl(current.id));
  await waitEditorReady(page);
  const counter = page.locator('[data-ghost-conflicts]');
  const hint = page.locator('[data-ghost-conflicts-hint]');
  await addHoldFromCatalog(page, 'Hold4');
  await attachSelectedAtCenter(page, 'Hold4', { x: 0.5, y: 0.22 });
  await expect(counter).toHaveAttribute('data-count', '0');
  let state = await sceneState(page);
  expect(state.ghostCount).toBe(1);
  expect(state.ghostVisible).toBe(false);

  // Trascinamento interattivo (Sposta) della presa grande sopra l'ombra piccola.
  const box = (await page.locator('[data-scene-canvas]').boundingBox())!;
  const toPixels = ([x, y]: readonly number[]) => ({ x: box.x + (x + 1) / 2 * box.width, y: box.y + (1 - y) / 2 * box.height });
  const from = toPixels(state.holdScreenPositions.Hold4);
  const to = toPixels(state.ghostScreenPositions[`${other.id}/Hold2`]);
  await page.getByRole('toolbar', { name: 'Azioni presa selezionata' }).getByRole('button', { name: 'Sposta', exact: true }).click();
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 15 });
  await page.mouse.up();
  await expect(counter).toHaveText('1 compenetrazione con altre vie', { timeout: 30_000 });
  await expect(counter).toHaveAttribute('data-count', '1');
  state = await sceneState(page);
  expect(state.lastActionResult?.status).toBe('committed');
  expect(state.ghostConflicts).toEqual([
    { holdId: 'Hold4', ghostRouteId: other.id, ghostRouteName: other.name, ghostHoldId: 'Hold2' },
  ]);
  // Ombre nascoste: scena pulita, ma il contatore avvisa e suggerisce come vedere il problema.
  expect(state.conflictHighlightedHoldIds).toEqual([]);
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText('Attiva «Mostra altre vie» per vederle in scena.');
  // Deselezione e zoom sul punto del conflitto: la camera non ricalcola i conflitti.
  await page.keyboard.press('Escape');
  await page.mouse.move(to.x, to.y);
  for (let step = 0; step < 20; step += 1) await page.mouse.wheel(0, -300);
  await page.waitForTimeout(300);
  expect((await sceneState(page)).ghostConflicts).toHaveLength(1);
  await screenshot(page, 'fix-ombre-nascoste');

  // Ombre visibili: ombra rossa disegnata sopra la presa e presa della via evidenziata in rosso.
  await page.getByRole('button', { name: 'Mostra altre vie' }).click();
  await expect(hint).toBeHidden();
  state = await sceneState(page);
  expect(state.ghostConflictObjectCount).toBe(1);
  expect(state.conflictHighlightedHoldIds).toEqual(['Hold4']);
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.waitForTimeout(300);
  await screenshot(page, 'fix-conflitto');

  // Il salvataggio di lavoro in corso e permesso, ma l'esito dichiara le compenetrazioni.
  await page.getByRole('button', { name: 'Salva struttura via' }).click();
  const warning = 'La via contiene 1 compenetrazione con altre vie: non potra essere completata finche resta.';
  await expect(page.locator('[data-catalog-feedback]')).toHaveText(`Via salvata. ${warning}`, { timeout: 60_000 });
  const notice = page.locator('[data-route-notice]');
  await expect(notice).toHaveAttribute('data-notice-key', 'save-conflicts');
  await expect(notice).toContainText(warning);
  await expect(notice.locator('li')).toHaveText([`Hold4: compenetra Hold2 della via "${other.name}".`]);
  expect((await revisionHoldsApi(page.request, current.id, 1)).map((hold) => hold.holdId)).toEqual(['Hold4']);

  // Il completamento resta bloccato finche la compenetrazione resta.
  await page.getByRole('button', { name: 'Completa la via' }).click();
  await expect(notice).toHaveAttribute('data-notice-key', 'complete-blocked', { timeout: 60_000 });
  await expect(notice.locator('li')).toHaveText([`Hold4: compenetra Hold2 della via "${other.name}".`]);
  expect((await sceneState(page)).conflictHighlightedHoldIds).toEqual(['Hold4']);
  expect((await fetchRouteApi(page.request, current.id)).revisions[0].status).toBe('InCorso');
});

test('il passaggio a Completata e bloccato da prese non agganciate', async ({ page }) => {
  const { current } = await zoneWithMountedRoute(page, { holds: [detachedHold('Hold1')] });
  await page.goto(editorUrl(current.id));
  await waitEditorReady(page);
  expect((await sceneState(page)).holdStates.Hold1.physicalState).toBe('detached');
  await page.getByRole('button', { name: 'Completa la via' }).click();
  const notice = page.locator('[data-route-notice]');
  await expect(notice).toHaveAttribute('data-notice-key', 'complete-blocked', { timeout: 60_000 });
  await expect(notice.locator('li')).toHaveText(['Hold1: non agganciata alla parete.']);
  await expect(page.locator('[data-ghost-conflicts]')).toHaveText('Nessuna compenetrazione con altre vie');
  expect((await fetchRouteApi(page.request, current.id)).revisions[0].status).toBe('InCorso');
});

test('modifiche non salvate: indicatore, conferma all\'uscita, beforeunload e conflitto di versione', async ({ page }) => {
  const zone = await createZoneApi(page.request, uniqueName('Zona Modifiche'));
  const route = await createRouteApi(page.request, zone.id, uniqueName('Via Modifiche'));
  // Dalla pagina della zona, cosi il pulsante indietro del browser ha una vista applicativa a cui tornare.
  await page.goto(`/#/zone/${zone.id}`);
  await page.locator(`[data-route-id="${route.id}"] [data-open-route]`).click();
  await waitEditorReady(page);
  const saveState = page.locator('[data-save-state]');
  await expect(saveState).toHaveText('Tutto salvato');
  await addHoldFromCatalog(page, 'Hold1');
  await expect(saveState).toHaveText('Modifiche non salvate');
  await expect(saveState).toHaveAttribute('data-save-state', 'dirty');

  // Uscita dalla vista: conferma esplicita, "Resta" annulla la navigazione.
  await page.getByRole('button', { name: 'Torna alla zona' }).click();
  const dialog = page.getByRole('dialog', { name: 'Modifiche non salvate' });
  await expect(dialog).toBeVisible();
  await screenshot(page, '12-conferma-uscita');
  await dialog.getByRole('button', { name: 'Resta nell\'editor' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-editor]')).toBeVisible();
  expect(page.url()).toContain(`#/vie/${route.id}/revisioni/1`);
  // Anche il pulsante indietro del browser chiede conferma.
  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Modifiche non salvate' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Resta nell\'editor' }).click();
  await expect(page.locator('[data-editor]')).toBeVisible();
  expect(page.url()).toContain(`#/vie/${route.id}/revisioni/1`);

  // beforeunload chiede conferma alla chiusura della pagina.
  const beforeUnload = new Promise<string>((resolve) => {
    page.once('dialog', (event) => { resolve(event.type()); void event.dismiss(); });
  });
  await page.close({ runBeforeUnload: true });
  expect(await beforeUnload).toBe('beforeunload');
  expect(page.isClosed()).toBe(false);

  // Un'altra sessione salva nel frattempo: il salvataggio e rifiutato senza sovrascrivere.
  await putRevisionContentApi(page.request, route.id, 1, [detachedHold('Hold3')]);
  await page.getByRole('button', { name: 'Salva struttura via' }).click();
  const notice = page.locator('[data-route-notice]');
  await expect(notice).toHaveAttribute('data-notice-key', 'save-error');
  await expect(notice).toContainText('La via e stata modificata nel frattempo');
  await expect(saveState).toHaveText('Modifiche non salvate');
  expect((await revisionHoldsApi(page.request, route.id, 1)).map((hold) => hold.holdId)).toEqual(['Hold3']);

  // Uscita senza salvare.
  await page.getByRole('button', { name: 'Torna alla zona' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Esci senza salvare' }).click();
  await expect(page.locator('[data-registry-view="zone"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: zone.name })).toBeVisible();
  expect(await page.evaluate(() => window.__ROUTE_SETTER_SCENE__)).toBeUndefined();
});

test('prese non ripristinabili: avviso con elenco e conferma prima di un salvataggio che le perderebbe', async ({ page }) => {
  const zone = await createZoneApi(page.request, uniqueName('Zona Prese Mancanti'));
  const route = await createRouteApi(page.request, zone.id, uniqueName('Via Prese Mancanti'));
  await putRevisionContentApi(page.request, route.id, 1, [attachedHold('Hold1'), attachedHold('Hold999', [0.5, 1.5, 0.6])]);
  await page.goto(editorUrl(route.id));
  await waitEditorReady(page);
  expect((await sceneState(page)).holdInstanceIds).toEqual(['Hold1']);
  const notice = page.locator('[data-route-notice]');
  await expect(notice).toHaveAttribute('data-notice-key', 'skipped');
  await expect(notice.locator('li')).toHaveText(['Hold999']);

  await page.getByRole('button', { name: 'Salva struttura via' }).click();
  const confirm = page.getByRole('dialog', { name: 'Prese non caricate' });
  await expect(confirm.locator('li')).toHaveText(['Hold999']);
  await confirm.getByRole('button', { name: 'Non salvare' }).click();
  expect((await revisionHoldsApi(page.request, route.id, 1)).map((hold) => hold.holdId)).toEqual(['Hold1', 'Hold999']);

  await page.getByRole('button', { name: 'Salva struttura via' }).click();
  await page.getByRole('dialog', { name: 'Prese non caricate' }).getByRole('button', { name: 'Salva comunque' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Via salvata.', { timeout: 60_000 });
  expect((await revisionHoldsApi(page.request, route.id, 1)).map((hold) => hold.holdId)).toEqual(['Hold1']);
  await expect(notice).toBeHidden();
});

test('uscire e rientrare nell\'editor rilascia e ricrea scena, listener e catalogo', async ({ page }) => {
  const zone = await createZoneApi(page.request, uniqueName('Zona Rientro'));
  const route = await createRouteApi(page.request, zone.id, uniqueName('Via Rientro'));
  for (let round = 0; round < 3; round += 1) {
    await page.goto(`/#/vie/${route.id}`);
    await waitEditorReady(page);
    await expect(page.locator('[data-scene-canvas]')).toHaveCount(1);
    await expect(page.locator('.hold-card').first()).toBeVisible();
    // Escape e gestito una sola volta: nessun listener residuo delle aperture precedenti.
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-catalog-feedback]')).toHaveText('Interazione annullata e presa deselezionata.');
    await page.getByRole('button', { name: 'Torna alla zona' }).click();
    await expect(page.locator('[data-registry-view="zone"]')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(await page.evaluate(() => window.__ROUTE_SETTER_SCENE__)).toBeUndefined();
  }
  // Rientro finale dalla scheda della via: l'editor funziona ancora (aggiunta e salvataggio).
  await page.locator(`[data-route-id="${route.id}"] [data-open-route]`).click();
  await waitEditorReady(page);
  await addHoldFromCatalog(page, 'Hold1');
  await page.getByRole('button', { name: 'Salva struttura via' }).click();
  await expect(page.locator('[data-catalog-feedback]')).toHaveText('Via salvata.', { timeout: 60_000 });
  expect((await revisionHoldsApi(page.request, route.id, 1)).map((hold) => hold.holdId)).toEqual(['Hold1']);
});

test('Revisioni: confronto a due stati con una revisione alla volta, prese non presenti rosse a strisce e legenda', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const zone = await createZoneApi(page.request, uniqueName('Zona Confronto'));
  const route = await createRouteApi(page.request, zone.id, uniqueName('Via Confronto'));
  const p1 = [-0.4, 1.4, 0.6];
  const p2 = [0.4, 1.4, 0.6];
  const p2moved = [0.4, 1.9, 0.6];
  const p3 = [0, 2.3, 0.6];
  // Revisione 1 montata, poi sostituita dalla 2 (Hold2 spostata, Hold3 aggiunta); la 3 e in corso.
  await putRevisionContentApi(page.request, route.id, 1, [attachedHold('Hold1', p1), attachedHold('Hold2', p2)]);
  await setRevisionStatusApi(page.request, route.id, 1, 'Completata');
  await setRevisionStatusApi(page.request, route.id, 1, 'Montata');
  expect((await page.request.post(`/api/routes/${route.id}/revisions`)).status()).toBe(201);
  await putRevisionContentApi(page.request, route.id, 2, [attachedHold('Hold1', p1), attachedHold('Hold2', p2moved), attachedHold('Hold3', p3)]);
  await setRevisionStatusApi(page.request, route.id, 2, 'Completata');
  await setRevisionStatusApi(page.request, route.id, 2, 'Montata');
  expect((await page.request.post(`/api/routes/${route.id}/revisions`)).status()).toBe(201);
  await putRevisionContentApi(page.request, route.id, 3, [attachedHold('Hold1', p1), attachedHold('Hold2', p2moved)]);

  await page.goto(editorUrl(route.id, 3));
  await waitEditorReady(page);
  const button = page.getByRole('button', { name: 'Revisioni' });
  const legend = page.locator('[data-revision-legend]');
  await expect(button).toBeEnabled();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(legend).toBeHidden();
  const before = await sceneState(page);
  expect(before.readOnly).toBe(false);
  expect(before.revisionComparisonActive).toBe(false);

  // Attivo sulla revisione piu recente: prese della via grigie, solo le prese della revisione 2 in posizione diversa.
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(legend).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  await expect(legend).toHaveAttribute('data-compared-revision', '2');
  const comparing = await sceneState(page);
  expect(comparing.revisionComparisonActive).toBe(true);
  expect(comparing.mutedHoldIds).toEqual(['Hold1', 'Hold2']);
  expect(comparing.missingHoldIds).toEqual([]);
  expect(comparing.revisionOverlayHolds).toEqual([{ revision: 2, holdId: 'Hold3', color: '#3b82f6' }]);
  expect([...comparing.holdInstanceIds].sort()).toEqual(['Hold1', 'Hold2']);
  const pick2 = legend.locator('[data-legend-revision="2"]');
  const pick1 = legend.locator('[data-legend-revision="1"]');
  await expect(pick2).toContainText('Revisione 2 · Montata');
  await expect(pick2).toHaveAttribute('aria-pressed', 'true');
  await expect(pick2).toHaveAttribute('data-legend-color', '#3b82f6');
  await expect(pick1).toContainText('Revisione 1 · Storica');
  await expect(pick1).toHaveAttribute('aria-pressed', 'false');
  await expect(pick1).toHaveAttribute('data-legend-color', '#22c55e');
  await expect(legend.locator('[data-legend-current]')).toContainText('Revisione 3 (in lavorazione)');
  await expect(legend.locator('[data-legend-current]')).toContainText('2 prese nella stessa posizione');
  await expect(legend.locator('[data-legend-selected="2"]')).toContainText('1 presa in posizione diversa');
  await expect(legend.locator('[data-legend-missing]')).toContainText('Non presenti nella revisione 2');
  await expect(legend.locator('[data-legend-missing]')).toHaveAttribute('data-legend-missing', '0');

  // Una revisione alla volta: la revisione 1 sostituisce la 2; Hold2, spostata rispetto alla 1, e rossa a strisce.
  await pick1.click();
  await expect(legend).toHaveAttribute('data-compared-revision', '1');
  await expect(legend).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
  await expect(pick1).toHaveAttribute('aria-pressed', 'true');
  await expect(pick2).toHaveAttribute('aria-pressed', 'false');
  const first = await sceneState(page);
  expect(first.revisionOverlayHolds).toEqual([{ revision: 1, holdId: 'Hold2', color: '#22c55e' }]);
  expect(first.mutedHoldIds).toEqual(['Hold1']);
  expect(first.missingHoldIds).toEqual(['Hold2']);
  await expect(legend.locator('[data-legend-selected="1"]')).toContainText('Revisione 1 · Storica');
  await expect(legend.locator('[data-legend-current]')).toContainText('1 presa nella stessa posizione');
  await expect(legend.locator('[data-legend-missing]')).toContainText('1 presa della revisione 3 assente o spostata: rosso a strisce');
  expect(await legend.locator('[data-legend-selected="1"] .legend-swatch').evaluate((element) => getComputedStyle(element).backgroundColor))
    .toBe('rgb(34, 197, 94)');
  expect(await legend.locator('[data-legend-missing] .legend-swatch').evaluate((element) => getComputedStyle(element).backgroundImage))
    .toContain('repeating-linear-gradient');
  // Solo visualizzazione: niente salvataggio, completamento ne aggiunte dal catalogo.
  expect(comparing.readOnly).toBe(true);
  await expect(page.getByRole('button', { name: 'Salva struttura via' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Completa la via' })).toBeDisabled();
  await page.locator('[data-hold-id="Hold4"] [data-use]').click({ force: true });
  expect([...(await sceneState(page)).holdInstanceIds].sort()).toEqual(['Hold1', 'Hold2']);
  await screenshot(page, '13-confronto-revisioni');

  // Di nuovo: le prese delle revisioni spariscono e la via torna con i suoi colori, modificabile.
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(legend).toBeHidden();
  const after = await sceneState(page);
  expect(after.revisionComparisonActive).toBe(false);
  expect(after.revisionOverlayHolds).toEqual([]);
  expect(after.mutedHoldIds).toEqual([]);
  expect(after.missingHoldIds).toEqual([]);
  expect(after.readOnly).toBe(false);
  expect(after.changeCount).toBe(before.changeCount);
  await expect(page.getByRole('button', { name: 'Salva struttura via' })).toBeEnabled();
  await addHoldFromCatalog(page, 'Hold4');
  expect([...(await sceneState(page)).holdInstanceIds].sort()).toEqual(['Hold1', 'Hold2', 'Hold4']);
});

test('Revisioni non disponibile per una via con una sola revisione', async ({ page }) => {
  const zone = await createZoneApi(page.request, uniqueName('Zona Singola'));
  const route = await createRouteApi(page.request, zone.id, uniqueName('Via Singola'));
  await page.goto(editorUrl(route.id));
  await waitEditorReady(page);
  const button = page.getByRole('button', { name: 'Revisioni' });
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute('title', 'La via ha una sola revisione.');
});
