import { holdDisplayName, holdSetEndpoints, type HoldManifest } from '../api/holdApi';
import { fetchHoldSet, isNotFoundError, type HoldSet } from '../api/holdSetApi';
import { createColorSwatch, createElement, holdCountLabel, requiredElement } from '../app/dom';
import { formatRoute, setFlashNotice } from '../app/router';
import { createHoldDetailsDialog, HoldDetailsModal } from '../catalog/holdDetailsModal';
import { SessionCatalog } from '../catalog/sessionCatalog';
import { loadPhysicsConfig } from '../config/physicsConfig';
import { ErrorReporter } from '../errors/ErrorReporter';
import { downloadGuideImage } from '../export/guideImage';
import { HoldOverlay } from '../interaction/holdOverlay';
import { createWallScene } from '../scene/wallScene';

/**
 * Avvia scena, catalogo del set scelto e ciclo di vita delle prese. Lo spazio di lavoro vive per
 * l'intera pagina: il router ricarica la pagina quando si entra, si esce o si cambia set, quindi
 * WebGL, Rapier e listener globali vengono rilasciati dal browser con il documento.
 */
export async function mountTracingWorkspace(app: HTMLElement, setId: string): Promise<void> {
  // Markup statico: nome del set e valori del manifest entrano solo come testo o attributi.
  app.innerHTML = `
    <main class="workspace" aria-labelledby="page-title">
      <header class="topbar">
        <div class="topbar-title">
          <p class="eyebrow">Indoor climbing workspace</p>
          <h1 id="page-title">The Route Setter</h1>
          <p class="active-set" data-active-set hidden>
            <span class="visually-hidden">Set attivo:</span>
            <span data-active-set-swatch></span>
            <span class="active-set-description" data-active-set-name></span>
          </p>
        </div>
        <nav class="topbar-actions" aria-label="Comandi tracciatura">
          <button type="button" data-generate-image disabled>Genera immagine</button>
          <a class="button-link secondary" href="#/tracciatura" data-change-set>Cambia set</a>
          <a class="button-link secondary" href="#/" data-go-home>Home</a>
        </nav>
        <p class="scene-status" role="status" data-scene-status>Caricamento parete...</p>
      </header>
      <div class="workspace-body">
        <aside class="catalog" aria-labelledby="catalog-title">
          <div class="catalog-heading">
            <div>
              <p class="eyebrow" data-catalog-eyebrow>Set attivo</p>
              <h2 id="catalog-title">Catalogo prese</h2>
            </div>
            <span class="catalog-count" data-catalog-count>0</span>
          </div>
          <p class="catalog-feedback" data-catalog-feedback aria-live="polite"></p>
          <div class="catalog-list" data-catalog-list></div>
        </aside>
        <section class="viewport" aria-label="Scena tridimensionale della parete" data-viewport>
        </section>
      </div>
    </main>
  `;
  const detailsDialog = createHoldDetailsDialog();
  app.append(detailsDialog);

  const viewport = requiredElement<HTMLElement>(app, '[data-viewport]');
  const status = requiredElement<HTMLElement>(app, '[data-scene-status]');
  const list = requiredElement<HTMLElement>(app, '[data-catalog-list]');
  const count = requiredElement<HTMLElement>(app, '[data-catalog-count]');
  const feedback = requiredElement<HTMLElement>(app, '[data-catalog-feedback]');
  const generateButton = requiredElement<HTMLButtonElement>(app, '[data-generate-image]');
  // Gli errori globali sono intercettati dal reporter della shell, che li inoltra a questo pannello (vedi viewFactory).
  const reporter = new ErrorReporter(message => { feedback.textContent = message; });
  const catalog = new SessionCatalog(holdSetEndpoints(setId), error => { feedback.textContent = reporter.report(error, 'Catalog'); });
  window.addEventListener('beforeunload', () => reporter.dispose(), { once: true });

  let holdSet: HoldSet;
  try {
    holdSet = await fetchHoldSet(setId);
  } catch (error) {
    if (isNotFoundError(error)) {
      // Il router ricarica la pagina uscendo dalla tracciatura: l'avviso sopravvive in sessionStorage.
      setFlashNotice('Il set scelto non esiste più: selezionane un altro.', 'error');
      await catalog.dispose();
      window.location.replace(formatRoute({ view: 'tracing-picker' }));
      return;
    }
    status.textContent = 'Set di prese non disponibile.';
    status.dataset.state = 'error';
    feedback.textContent = reporter.report(error, 'Bootstrap', 'Impossibile caricare il set di prese.');
    list.replaceChildren(createElement('p', 'catalog-empty', 'Catalogo non disponibile: torna alla scelta del set o ricarica la pagina.'));
    await catalog.dispose();
    return;
  }
  renderActiveSet(app, holdSet);
  const details = new HoldDetailsModal(detailsDialog);
  const detailsContext = { setName: holdSet.name, setColor: holdSet.color };

  try {
    const physicsConfig = await loadPhysicsConfig();
    // Il catalogo non blocca la parete: un suo errore viene mostrato nel pannello a scena pronta.
    let catalogError: string | null = null;
    const catalogLoading = catalog.loadManifest().then(() => undefined, (error: unknown) => {
      catalogError = reporter.report(error, 'Catalog', 'Impossibile caricare il catalogo delle prese.');
    });
    const scene = await createWallScene(viewport, status, physicsConfig,
      error => { feedback.textContent = reporter.report(error, 'Scene'); });
    window.addEventListener('beforeunload', () => { details.close(); scene.dispose(); }, { once: true });
    await catalogLoading;
    const holdNames = new Map<string, string>(catalogError === null
      ? (await catalog.loadManifest()).map((hold): [string, string] => [hold.id, holdDisplayName(hold)])
      : []);

    /** Mostra lo stato vuoto del catalogo distinguendo set vuoto e prese tutte in scena. */
    const showEmpty = async (): Promise<void> => {
      const total = (await catalog.loadManifest()).length;
      list.replaceChildren(createElement('p', 'catalog-empty', total === 0
        ? 'Nessuna presa nel set: caricale dall’anagrafica.'
        : 'Tutte le prese sono in scena.'));
    };

    /** Ridisegna le card delle prese disponibili del set. */
    const renderCatalog = async (): Promise<void> => {
      if (catalogError !== null) {
        count.textContent = '0';
        list.replaceChildren(createElement('p', 'catalog-empty', 'Catalogo non disponibile: ricarica la pagina per riprovare.'));
        feedback.textContent = catalogError;
        return;
      }
      const holds = await catalog.availableHolds();
      list.replaceChildren();
      count.textContent = holds.length.toString();
      if (holds.length === 0) {
        await showEmpty();
      }

      holds.forEach((hold) => {
        const name = holdDisplayName(hold);
        list.append(createHoldCard(
          hold,
          catalog,
          async () => {
            if (!catalog.use(hold.id)) {
              return;
            }
            feedback.textContent = `Caricamento ${name}...`;
            list.querySelector<HTMLElement>(`[data-hold-id="${CSS.escape(hold.id)}"]`)?.remove();
            count.textContent = String(Math.max(0, Number(count.textContent) - 1));
            if (Number(count.textContent) === 0) {
              await showEmpty();
            }
            try {
              await scene.addHold(hold);
              feedback.textContent = `${name} aggiunta alla scena.`;
            } catch (error) {
              catalog.release(hold.id);
              feedback.textContent = reporter.report(error, 'HoldPlacement', 'Impossibile aggiungere la presa.');
              await renderCatalog();
            }
          },
          async () => {
            feedback.textContent = `Apertura dettagli ${name}...`;
            try {
              await details.open(hold, detailsContext);
              feedback.textContent = '';
            } catch (error) {
              feedback.textContent = reporter.report(error, 'HoldDetails', 'Impossibile mostrare i dettagli.');
            }
          },
        ));
      });
    };
    generateButton.disabled = false;
    generateButton.addEventListener('click', async () => {
      if (generateButton.disabled) return;
      generateButton.disabled = true;
      document.documentElement.dataset.exporting = 'true';
      feedback.textContent = 'Generazione immagine guida...';
      try {
        const result = await scene.generateGuideImage();
        downloadGuideImage(result.blob);
        feedback.textContent = `Immagine guida generata (${result.width}×${result.height} px).`;
      } catch (error) {
        feedback.textContent = reporter.report(error, 'ImageExport', 'Impossibile generare immagine guida.');
      } finally {
        delete document.documentElement.dataset.exporting;
        generateButton.disabled = false;
      }
    });

    /** Nome leggibile di una presa del set a partire dal suo id. */
    const nameOf = async (id: string): Promise<string> => {
      const hold = (await catalog.loadManifest()).find((candidate) => candidate.id === id);
      return hold ? holdDisplayName(hold) : id;
    };
    /** Riporta nel catalogo la presa selezionata. */
    const removeSelected = async (): Promise<void> => {
      const selectedId = scene.selectedHoldId();
      if (!selectedId || !scene.removeHold(selectedId)) {
        return;
      }
      catalog.release(selectedId);
      feedback.textContent = `${await nameOf(selectedId)} riportata nel catalogo.`;
      await renderCatalog();
    };
    /** Apre il modale dettagli per la presa selezionata in scena. */
    const showSelectedDetails = async (): Promise<void> => {
      const selectedId = scene.selectedHoldId();
      if (!selectedId) return;
      const hold = (await catalog.loadManifest()).find((candidate) => candidate.id === selectedId);
      if (!hold) {
        feedback.textContent = 'Dettagli della presa non disponibili.';
        return;
      }
      feedback.textContent = `Apertura dettagli ${holdDisplayName(hold)}...`;
      try {
        await details.open(hold, detailsContext);
        feedback.textContent = '';
      } catch (error) {
        feedback.textContent = reporter.report(error, 'HoldDetails', 'Impossibile mostrare i dettagli.');
      }
    };
    const overlay = new HoldOverlay(viewport, {
      details: () => void showSelectedDetails(),
      attach: () => scene.beginAttachTargeting(),
      detach: () => scene.detachSelected(),
      moveMode: () => scene.beginMoving(),
      move: (direction) => scene.moveSelected(direction),
      beginMoveDrag: (direction, point, pointerId) => scene.beginMoveDrag(direction, point, pointerId),
      updateMoveDrag: (point, pointerId) => scene.updateMoveDrag(point, pointerId),
      commitMoveDrag: (pointerId) => scene.commitMoveDrag(pointerId),
      rotateMode: () => scene.beginRotating(),
      rotate: (direction, steps) => scene.rotateSelected(direction, steps),
      beginRotationDrag: (point, pointerId) => scene.beginRotationDrag(point, pointerId),
      updateRotationDrag: (point, pointerId) => scene.updateRotationDrag(point, pointerId),
      commitRotationDrag: (pointerId) => scene.commitRotationDrag(pointerId),
      cancelTransformDrag: () => scene.cancelTransformDrag(),
      remove: () => void removeSelected(),
      cancel: () => scene.cancelInteraction(),
      setOrbitEnabled: (enabled) => scene.setOrbitEnabled(enabled),
      feedback: (action) => { feedback.textContent = action.message; },
    });
    let lastActionResult = scene.interactionSnapshot().lastActionResult;
    scene.onInteractionChange((snapshot) => {
      overlay.update(snapshot);
      if (!document.documentElement.dataset.exporting) generateButton.disabled = snapshot.failed === true || snapshot.dragPreview !== null;
      if (snapshot.failed) {
        list.querySelectorAll<HTMLButtonElement>('[data-use]').forEach(button => { button.disabled = true; });
      }
      if (snapshot.lastActionResult !== lastActionResult) {
        lastActionResult = snapshot.lastActionResult;
        if (lastActionResult) feedback.textContent = lastActionResult.message;
      }
      if (snapshot.selected) feedback.textContent ||= `${holdNames.get(snapshot.selected.id) ?? snapshot.selected.id} selezionata.`;
    });
    window.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      overlay.cancel();
      scene.cancelInteraction();
      scene.clearSelection();
      feedback.textContent = 'Interazione annullata e presa deselezionata.';
    });
    window.addEventListener('blur', () => {
      overlay.cancel();
      scene.cancelInteraction();
    });

    await renderCatalog();
    if (catalogError === null) await catalog.watchReadiness(renderCatalog);
    window.addEventListener('beforeunload', () => void catalog.dispose(), { once: true });
  } catch (error) {
    status.textContent = 'Impossibile inizializzare l’applicazione.';
    status.dataset.state = 'error';
    feedback.textContent = reporter.report(error, 'Bootstrap', 'Impossibile inizializzare applicazione.');
    await catalog.dispose();
  }
}

/** Mostra nell'intestazione il set attivo (campione colore e nome; descrizione nel suggerimento). */
function renderActiveSet(app: HTMLElement, set: HoldSet): void {
  const container = requiredElement<HTMLElement>(app, '[data-active-set]');
  requiredElement<HTMLElement>(container, '[data-active-set-swatch]').replaceWith(createColorSwatch(set.color));
  requiredElement<HTMLElement>(container, '[data-active-set-name]').textContent = set.name;
  container.dataset.setId = set.id;
  container.title = [set.name, set.description, holdCountLabel(set.holdCount), set.color.toUpperCase()]
    .filter((part) => part.length > 0).join(' · ');
  container.hidden = false;
  document.title = `${set.name} · Tracciatura · The Route Setter`;
}

/** Crea una card catalogo e avvia il caricamento cache della relativa preview. */
function createHoldCard(
  hold: HoldManifest,
  catalog: SessionCatalog,
  onUse: () => Promise<void>,
  onDetails: () => Promise<void>,
): HTMLElement {
  const name = holdDisplayName(hold);
  const card = document.createElement('article');
  card.className = 'hold-card';
  card.dataset.holdId = hold.id;
  // Markup statico: i valori del manifest entrano solo come testo o attributi, mai come HTML.
  card.innerHTML = `
    <div class="hold-preview" data-preview><span>Anteprima non disponibile</span></div>
    <div class="hold-card-body">
      <div>
        <h3 data-hold-title></h3>
        <span class="collider-state" data-collider-state></span>
      </div>
      <p class="collider-failure" data-collider-failure hidden></p>
      <div class="hold-actions">
        <button type="button" data-use>Utilizza</button>
        <button type="button" class="secondary" data-details>Dettagli</button>
      </div>
    </div>
  `;
  const title = requiredElement<HTMLElement>(card, '[data-hold-title]');
  title.textContent = name;
  title.title = name;
  const state = requiredElement<HTMLElement>(card, '[data-collider-state]');
  state.dataset.state = hold.colliderStatus.toLowerCase();
  state.textContent = hold.colliderStatus;
  const failure = requiredElement<HTMLElement>(card, '[data-collider-failure]');
  failure.hidden = hold.colliderStatus !== 'Failed' || !hold.colliderFailureReason;
  failure.textContent = hold.colliderFailureReason ?? '';
  requiredElement<HTMLButtonElement>(card, '[data-use]').disabled = hold.colliderStatus !== 'Ready';

  const preview = requiredElement<HTMLElement>(card, '[data-preview]');
  void catalog.loadPreview(hold).then((url) => {
    if (!url || !preview.isConnected) {
      return;
    }
    const image = new Image();
    image.src = url;
    image.alt = `Anteprima ${name}`;
    image.loading = 'eager';
    preview.replaceChildren(image);
  });

  requiredElement<HTMLButtonElement>(card, '[data-use]').addEventListener('click', () => void onUse());
  requiredElement<HTMLButtonElement>(card, '[data-details]').addEventListener('click', () => void onDetails());
  return card;
}
