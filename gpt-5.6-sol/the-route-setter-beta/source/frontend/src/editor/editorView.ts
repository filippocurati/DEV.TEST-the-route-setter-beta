import type { HoldManifest } from '../api/holdApi';
import { httpStatusOf } from '../api/http';
import {
  changeRevisionStatus,
  fetchPlacedHolds,
  fetchRevision,
  fetchRoute,
  saveRevisionContent,
  updateRoute,
  uploadRevisionPreview,
  type PlacedHoldsEntry,
  type Revision,
  type RouteDetail,
} from '../api/routeApi';
import { choiceDialog, confirmDialog, nameDescriptionDialog } from '../app/dialogs';
import { el, plural, requiredElement } from '../app/dom';
import { chainLabel, STATUS_LABELS } from '../app/statusRules';
import { UnsavedTracker } from '../app/unsavedTracker';
import type { AppView, ViewContext } from '../app/view';
import { HoldDetailsModal } from '../catalog/holdDetailsModal';
import { SessionCatalog } from '../catalog/sessionCatalog';
import { loadPhysicsConfig } from '../config/physicsConfig';
import { toAppError } from '../errors/AppError';
import { downloadGuideImage } from '../export/guideImage';
import { HoldOverlay } from '../interaction/holdOverlay';
import type { GhostConflict } from '../routes/routeTypes';
import { createWallScene, type WallSceneController } from '../scene/wallScene';
import {
  browserPreferenceStorage,
  completionProblems,
  conflictCountLabel,
  readGhostPreference,
  savedWithConflictsMessage,
  toGhostRoutes,
  writeGhostPreference,
} from './ghostPreference';

/** Revisione da aprire nell'editor. */
export interface EditorTarget {
  readonly routeId: string;
  readonly revision: number;
}

type NoticeKind = 'info' | 'warning' | 'error';

/**
 * Editor 3D di una revisione: scena, catalogo, overlay, salvataggio, ombre delle altre vie,
 * dati anagrafici della via, passaggio a Completata e riapertura di una revisione completata.
 * Sola lettura se la revisione non e in corso.
 * Tutte le risorse e i listener globali sono registrati nel montaggio e rilasciati da dispose.
 */
export function mountEditorView(root: HTMLElement, target: EditorTarget, context: ViewContext): AppView {
  const { reporter } = context;
  root.innerHTML = EDITOR_MARKUP;
  const workspace = requiredElement<HTMLElement>(root, '[data-editor]');
  const viewport = requiredElement<HTMLElement>(root, '[data-viewport]');
  const status = requiredElement<HTMLElement>(root, '[data-scene-status]');
  const list = requiredElement<HTMLElement>(root, '[data-catalog-list]');
  const count = requiredElement<HTMLElement>(root, '[data-catalog-count]');
  const feedback = requiredElement<HTMLElement>(root, '[data-catalog-feedback]');
  const catalogEyebrow = requiredElement<HTMLElement>(root, '[data-catalog-eyebrow]');
  const catalogTitle = requiredElement<HTMLElement>(root, '#catalog-title');
  const generateButton = requiredElement<HTMLButtonElement>(root, '[data-generate-image]');
  const exitButton = requiredElement<HTMLButtonElement>(root, '[data-exit]');
  const saveButton = requiredElement<HTMLButtonElement>(root, '[data-save]');
  const completeButton = requiredElement<HTMLButtonElement>(root, '[data-complete]');
  const reopenButton = requiredElement<HTMLButtonElement>(root, '[data-reopen]');
  const revisionsButton = requiredElement<HTMLButtonElement>(root, '[data-route-revisions]');
  const editRouteButton = requiredElement<HTMLButtonElement>(root, '[data-edit-route]');
  const routeChain = requiredElement<HTMLElement>(root, '[data-route-chain]');
  const ghostButton = requiredElement<HTMLButtonElement>(root, '[data-ghost-toggle]');
  const routeName = requiredElement<HTMLElement>(root, '[data-route-name]');
  const revisionLabel = requiredElement<HTMLElement>(root, '[data-revision-label]');
  const statusBadge = requiredElement<HTMLElement>(root, '[data-revision-status]');
  const saveState = requiredElement<HTMLElement>(root, '[data-save-state]');
  const conflictCounter = requiredElement<HTMLElement>(root, '[data-ghost-conflicts]');
  const conflictHint = requiredElement<HTMLElement>(root, '[data-ghost-conflicts-hint]');
  const notice = requiredElement<HTMLElement>(root, '[data-route-notice]');
  const details = new HoldDetailsModal(requiredElement<HTMLDialogElement>(root, '[data-details-dialog]'));
  const catalog = new SessionCatalog(error => { feedback.textContent = reporter.report(error, 'Catalog'); });
  const preferences = browserPreferenceStorage();

  let disposed = false;
  let scene: WallSceneController | null = null;
  let overlay: HoldOverlay | null = null;
  let route: RouteDetail | null = null;
  let revision: Revision | null = null;
  let version = 0;
  let editable = false;
  let tracker: UnsavedTracker | null = null;
  let manifest: readonly HoldManifest[] = [];
  let catalogError: string | null = null;
  let skippedHolds: string[] = [];
  let ghostsVisible = false;
  let ghostsReliable = false;
  let busy = false;
  let sceneFailed = false;
  const cleanups: Array<() => void> = [];

  /** Registra un listener su window rimosso da dispose. */
  function listenWindow<K extends keyof WindowEventMap>(type: K, listener: (event: WindowEventMap[K]) => void): void {
    window.addEventListener(type, listener);
    cleanups.push(() => window.removeEventListener(type, listener));
  }

  listenWindow('beforeunload', (event) => {
    if (!tracker?.dirty) return;
    event.preventDefault();
    event.returnValue = '';
  });
  // Senza dati della via (caricamento fallito) si torna all'elenco delle zone.
  exitButton.addEventListener('click', () => context.navigate(route ? { view: 'zone', zoneId: route.zoneId } : { view: 'zones' }));
  revisionsButton.addEventListener('click', () => context.navigate({ view: 'route', routeId: target.routeId }));
  editRouteButton.addEventListener('click', () => void runExclusive(editRouteData));
  reopenButton.addEventListener('click', () => void runExclusive(reopen));
  saveButton.addEventListener('click', () => void runExclusive(save));
  completeButton.addEventListener('click', () => void runExclusive(complete));
  ghostButton.addEventListener('click', () => setGhostsVisible(!ghostsVisible));
  requiredElement<HTMLButtonElement>(root, '[data-close-notice]').addEventListener('click', clearNotice);

  /** Mostra un avviso nella scena; i testi entrano solo come textContent. */
  function showNotice(kind: NoticeKind, title: string, message: string, items: readonly string[] = [], key = ''): void {
    notice.hidden = false;
    notice.dataset.kind = kind;
    notice.dataset.noticeKey = key;
    requiredElement<HTMLElement>(notice, '[data-notice-title]').textContent = title;
    requiredElement<HTMLElement>(notice, '[data-notice-message]').textContent = message;
    const listElement = requiredElement<HTMLElement>(notice, '[data-notice-items]');
    listElement.replaceChildren(...items.map((item) => el('li', { text: item })));
    listElement.hidden = items.length === 0;
  }

  /** Nasconde l'avviso corrente. */
  function clearNotice(): void {
    notice.hidden = true;
    notice.dataset.noticeKey = '';
  }

  /** Allinea indicatore di salvataggio e pulsanti allo stato corrente. */
  function refreshControls(): void {
    const snapshot = tracker?.snapshot();
    saveState.dataset.saveState = snapshot?.state ?? 'loading';
    saveState.textContent = snapshot?.label ?? 'Caricamento...';
    const ready = scene !== null && !sceneFailed && tracker !== null;
    saveButton.disabled = !ready || !editable || busy;
    completeButton.disabled = !ready || !editable || busy;
    reopenButton.disabled = !ready || busy;
    editRouteButton.disabled = route === null || busy;
    ghostButton.disabled = !ready || busy;
  }

  /** Impedisce operazioni concorrenti di salvataggio e cambio di stato. */
  async function runExclusive(operation: () => Promise<unknown>): Promise<void> {
    if (busy || disposed) return;
    busy = true;
    refreshControls();
    try {
      await operation();
    } finally {
      busy = false;
      if (!disposed) refreshControls();
    }
  }

  /** Applica la visibilita delle ombre e ricorda la scelta. */
  function setGhostsVisible(visible: boolean): void {
    ghostsVisible = visible;
    scene?.setGhostVisibility(visible);
    ghostButton.setAttribute('aria-pressed', String(visible));
    writeGhostPreference(preferences, visible);
    renderConflictHint();
  }

  /** Aggiorna il contatore delle compenetrazioni, visibile anche a ombre nascoste. */
  function renderConflicts(conflicts: readonly GhostConflict[]): void {
    conflictCounter.textContent = conflictCountLabel(conflicts.length);
    conflictCounter.dataset.count = String(conflicts.length);
    renderConflictHint();
    // L'avviso del salvataggio con compenetrazioni decade quando l'ultima viene risolta.
    if (conflicts.length === 0 && notice.dataset.noticeKey === 'save-conflicts') clearNotice();
  }

  /** Con compenetrazioni e ombre nascoste suggerisce di attivare "Mostra altre vie" per vederle. */
  function renderConflictHint(): void {
    const count = Number(conflictCounter.dataset.count ?? '0');
    conflictCounter.dataset.ghostsVisible = String(ghostsVisible);
    conflictHint.hidden = count === 0 || ghostsVisible;
  }

  /** Carica le ombre delle vie Completate e Montate della zona; restituisce false se non verificabili. */
  async function loadGhosts(entries: readonly PlacedHoldsEntry[]): Promise<boolean> {
    if (!scene || !route) return false;
    const ghosts = toGhostRoutes(entries, route.id);
    if (ghosts.length > 0 && catalogError !== null) {
      ghostButton.title = 'Ombre non disponibili: catalogo delle prese non caricato.';
      return false;
    }
    await scene.setGhostRoutes(ghosts, manifest);
    ghostButton.title = ghosts.length === 0
      ? 'Nessun\'altra via completata o montata in questa zona.'
      : `${plural(ghosts.length, 'altra via', 'altre vie')} completate o montate in questa zona.`;
    const skipped = scene.ghostSkipped();
    if (skipped.length > 0) {
      showNotice('warning', 'Ombre incomplete', 'Alcune prese delle altre vie non sono disponibili e non sono mostrate:',
        skipped.map((hold) => `${hold.holdId} (via "${hold.routeName}")`), 'ghost-skipped');
      return false;
    }
    return true;
  }

  /** Salva contenuto e miniatura; restituisce true se il contenuto e stato salvato. */
  async function save(): Promise<boolean> {
    if (!scene || !tracker || !editable || disposed) return false;
    if (skippedHolds.length > 0) {
      const confirmed = await confirmDialog({
        title: 'Prese non caricate',
        message: 'Queste prese della via non sono state caricate. Salvando ora verranno tolte definitivamente dalla via.',
        details: skippedHolds,
        confirmLabel: 'Salva comunque',
        cancelLabel: 'Non salvare',
        danger: true,
      });
      if (!confirmed || disposed) return false;
    }
    const capturedCount = tracker.beginSave();
    refreshControls();
    let state;
    try {
      state = scene.exportState();
    } catch (error) {
      tracker.failSave();
      reporter.report(error, 'RouteSave', 'Impossibile leggere la scena.');
      showNotice('error', 'Salvataggio non riuscito',
        'La scena non e piu disponibile: ricarica la pagina. Le modifiche non salvate andranno perse.');
      return false;
    }
    try {
      const saved = await saveRevisionContent(target.routeId, target.revision, version, state);
      version = saved.version;
      tracker.completeSave(capturedCount);
      if (skippedHolds.length > 0) {
        skippedHolds = [];
        if (notice.dataset.noticeKey === 'skipped') clearNotice();
      }
    } catch (error) {
      tracker.failSave();
      const appError = toAppError(error, 'Impossibile salvare la via.');
      const status = httpStatusOf(appError);
      if (status !== 409) reporter.report(appError, 'RouteSave');
      if (!disposed) {
        showNotice('error', 'Salvataggio non riuscito',
          `${appError.publicMessage} Le modifiche sono ancora solo in questa pagina.`, [], 'save-error');
      }
      return false;
    } finally {
      if (!disposed) refreshControls();
    }
    if (notice.dataset.noticeKey === 'save-error' || notice.dataset.noticeKey === 'save-conflicts') clearNotice();
    // Il salvataggio di lavoro in corso e permesso anche con compenetrazioni, ma l'esito lo dichiara.
    const conflicts = scene.ghostConflicts();
    const conflictWarning = conflicts.length > 0 ? savedWithConflictsMessage(conflicts.length) : '';
    try {
      const preview = await scene.generateRoutePreview();
      await uploadRevisionPreview(target.routeId, target.revision, preview);
      if (!disposed) {
        feedback.textContent = conflicts.length > 0 ? `Via salvata. ${conflictWarning}` : 'Via salvata.';
        if (conflicts.length > 0) {
          showNotice('warning', 'Via salvata con compenetrazioni', conflictWarning,
            completionProblems([], conflicts), 'save-conflicts');
        }
      }
    } catch (error) {
      reporter.report(error, 'RoutePreview', 'Impossibile aggiornare la miniatura della via.');
      if (!disposed) {
        showNotice('warning', 'Via salvata',
          'Le prese sono state salvate, ma la miniatura non e stata aggiornata. Verra rigenerata al prossimo salvataggio.'
            + (conflicts.length > 0 ? ` ${conflictWarning}` : ''),
          completionProblems([], conflicts), 'preview-error');
      }
    }
    return true;
  }

  /** Salva, verifica prese sganciate e compenetrazioni con le altre vie, poi chiede Completata. */
  async function complete(): Promise<void> {
    if (!scene || !route) return;
    if (!(await save()) || disposed) return;
    let reliable = false;
    try {
      const entries = await fetchPlacedHolds(route.zoneId, route.id);
      reliable = await loadGhosts(entries);
    } catch (error) {
      reporter.report(error, 'RouteGhosts', 'Impossibile caricare le prese delle altre vie.');
    }
    if (disposed) return;
    ghostsReliable = reliable;
    const conflicts = scene.ghostConflicts();
    const detached = scene.exportState().holds
      .filter((hold) => hold.physicalState === 'detached')
      .map((hold) => hold.holdId);
    if (conflicts.length > 0 || detached.length > 0) {
      if (conflicts.length > 0) setGhostsVisible(true);
      showNotice('error', 'Impossibile completare la via',
        'La via e salvata ma resta in corso. Correggi questi punti e riprova:',
        completionProblems(detached, conflicts), 'complete-blocked');
      return;
    }
    if (!ghostsReliable) {
      showNotice('error', 'Impossibile completare la via',
        'Non e stato possibile verificare le compenetrazioni con tutte le altre vie della zona. Riprova piu tardi.',
        [], 'complete-blocked');
      return;
    }
    try {
      await changeRevisionStatus(target.routeId, target.revision, 'Completata', version);
    } catch (error) {
      const appError = toAppError(error, 'Impossibile completare la via.');
      if (httpStatusOf(appError) !== 409) reporter.report(appError, 'RouteStatus');
      if (!disposed) showNotice('error', 'Impossibile completare la via', appError.publicMessage, [], 'complete-blocked');
      return;
    }
    // Si resta nell'editor, ora in sola lettura: da qui si puo riaprire la revisione.
    context.navigate({ view: 'editor', routeId: target.routeId, revision: target.revision },
      { force: true, flash: `Revisione ${target.revision} completata.` });
  }

  /** Riporta in corso la revisione completata (non ancora montata) e la riapre modificabile. */
  async function reopen(): Promise<void> {
    if (!revision || revision.status !== 'Completata') return;
    try {
      await changeRevisionStatus(target.routeId, target.revision, 'InCorso', version);
    } catch (error) {
      const appError = toAppError(error, 'Impossibile riaprire la revisione.');
      if (httpStatusOf(appError) !== 409) reporter.report(appError, 'RouteStatus');
      if (!disposed) showNotice('error', 'Impossibile riaprire la revisione', appError.publicMessage, [], 'reopen-error');
      return;
    }
    if (disposed) return;
    context.navigate({ view: 'editor', routeId: target.routeId, revision: target.revision },
      { force: true, flash: `Revisione ${target.revision} riaperta.` });
  }

  /** Modifica nome, numero della catena e descrizione della via senza uscire dall'editor. */
  async function editRouteData(): Promise<void> {
    if (!route) return;
    const current = route;
    const saved = await nameDescriptionDialog({
      title: 'Dati della via',
      submitLabel: 'Salva dati',
      initial: { name: current.name, description: current.description },
      chainNumber: { initial: current.chainNumber },
      onSubmit: async (values) => {
        try {
          const updated = await updateRoute(current.id, {
            name: values.name, description: values.description, chainNumber: values.chainNumber,
          });
          if (!disposed) {
            route = updated;
            renderRouteData(updated);
          }
          return null;
        } catch (error) {
          return toAppError(error, 'Impossibile aggiornare la via.').publicMessage;
        }
      },
    });
    if (saved && !disposed) feedback.textContent = 'Dati della via salvati.';
  }

  /** Mostra nome e numero della catena della via nella barra superiore. */
  function renderRouteData(current: RouteDetail): void {
    routeName.textContent = current.name;
    const chain = chainLabel(current.chainNumber);
    routeChain.textContent = chain ?? '';
    routeChain.hidden = chain === null;
  }

  /** Mostra le prese della via in sola lettura al posto del catalogo. */
  function renderReadOnlyPanel(current: Revision): void {
    catalogEyebrow.textContent = 'Sola lettura';
    catalogTitle.textContent = 'Prese della via';
    count.textContent = String(current.holds.length);
    const explanation = current.status === 'Montata'
      ? 'Revisione montata: per modificarla crea una nuova revisione dal dettaglio della via.'
      : current.status === 'Completata'
        ? 'Revisione completata: per modificarla usa «Riapri».'
        : current.status === 'Smontata'
          ? 'Revisione smontata: resta consultabile come storico.'
          : 'Le prese della via non sono modificabili in questa sessione.';
    list.replaceChildren(
      el('p', { className: 'catalog-empty', text: explanation, dataset: { readonlyNote: '' } }),
      ...current.holds.map((hold) => el('div', { className: 'readonly-hold', dataset: { readonlyHold: hold.holdId } }, [
        el('span', { text: hold.holdId }),
        el('span', { className: 'collider-state', text: hold.physicalState === 'attached' ? 'Agganciata' : 'Non agganciata' }),
      ])),
    );
  }

  /** Disegna il catalogo delle prese disponibili, escluse quelle gia in scena. */
  async function renderCatalog(): Promise<void> {
    if (disposed || !scene) return;
    if (catalogError !== null) {
      count.textContent = '0';
      list.innerHTML = '<p class="catalog-empty">Catalogo non disponibile: ricarica la pagina per riprovare.</p>';
      feedback.textContent = catalogError;
      return;
    }
    const activeScene = scene;
    const holds = await catalog.availableHolds();
    if (disposed) return;
    list.replaceChildren();
    count.textContent = holds.length.toString();
    if (holds.length === 0) {
      list.innerHTML = '<p class="catalog-empty">Tutte le prese sono in scena.</p>';
    }

    holds.forEach((hold) => {
      list.append(createHoldCard(
        hold,
        catalog,
        async () => {
          if (!catalog.use(hold.id)) {
            return;
          }
          feedback.textContent = `Caricamento ${hold.id}...`;
          list.querySelector<HTMLElement>(`[data-hold-id="${CSS.escape(hold.id)}"]`)?.remove();
          count.textContent = String(Math.max(0, Number(count.textContent) - 1));
          if (Number(count.textContent) === 0) {
            list.innerHTML = '<p class="catalog-empty">Tutte le prese sono in scena.</p>';
          }
          try {
            await activeScene.addHold(hold);
            if (!disposed) feedback.textContent = `${hold.id} aggiunta alla scena.`;
          } catch (error) {
            catalog.release(hold.id);
            if (disposed) return;
            feedback.textContent = reporter.report(error, 'HoldPlacement', 'Impossibile aggiungere la presa.');
            await renderCatalog();
          }
        },
        async () => {
          feedback.textContent = `Apertura dettagli ${hold.id}...`;
          try {
            await details.open(hold);
            feedback.textContent = '';
          } catch (error) {
            feedback.textContent = reporter.report(error, 'HoldDetails', 'Impossibile mostrare i dettagli.');
          }
        },
      ));
    });
  }

  /** Collega overlay, comandi della scena e listener globali dell'editor. */
  function wireScene(activeScene: WallSceneController): void {
    generateButton.addEventListener('click', async () => {
      if (generateButton.disabled) return;
      generateButton.disabled = true;
      document.documentElement.dataset.exporting = 'true';
      feedback.textContent = 'Generazione immagine guida...';
      try {
        const result = await activeScene.generateGuideImage();
        downloadGuideImage(result.blob);
        if (!disposed) feedback.textContent = `Immagine guida generata (${result.width}×${result.height} px).`;
      } catch (error) {
        if (!disposed) feedback.textContent = reporter.report(error, 'ImageExport', 'Impossibile generare immagine guida.');
      } finally {
        delete document.documentElement.dataset.exporting;
        generateButton.disabled = disposed;
      }
    });

    const removeSelected = (): void => {
      const selectedId = activeScene.selectedHoldId();
      if (!selectedId || !activeScene.removeHold(selectedId)) {
        return;
      }
      catalog.release(selectedId);
      feedback.textContent = `${selectedId} riportata nel catalogo.`;
      void renderCatalog();
    };
    const showSelectedDetails = async (): Promise<void> => {
      const selectedId = activeScene.selectedHoldId();
      if (!selectedId) return;
      const hold = (await catalog.loadManifest()).find((candidate) => candidate.id === selectedId);
      if (!hold) {
        feedback.textContent = 'Dettagli della presa non disponibili.';
        return;
      }
      feedback.textContent = `Apertura dettagli ${hold.id}...`;
      try {
        await details.open(hold);
        feedback.textContent = '';
      } catch (error) {
        feedback.textContent = reporter.report(error, 'HoldDetails', 'Impossibile mostrare i dettagli.');
      }
    };
    const activeOverlay = new HoldOverlay(viewport, {
      details: () => void showSelectedDetails(),
      attach: () => activeScene.beginAttachTargeting(),
      detach: () => activeScene.detachSelected(),
      moveMode: () => activeScene.beginMoving(),
      move: (direction) => activeScene.moveSelected(direction),
      beginMoveDrag: (direction, point, pointerId) => activeScene.beginMoveDrag(direction, point, pointerId),
      updateMoveDrag: (point, pointerId) => activeScene.updateMoveDrag(point, pointerId),
      commitMoveDrag: (pointerId) => activeScene.commitMoveDrag(pointerId),
      rotateMode: () => activeScene.beginRotating(),
      rotate: (direction, steps) => activeScene.rotateSelected(direction, steps),
      beginRotationDrag: (point, pointerId) => activeScene.beginRotationDrag(point, pointerId),
      updateRotationDrag: (point, pointerId) => activeScene.updateRotationDrag(point, pointerId),
      commitRotationDrag: (pointerId) => activeScene.commitRotationDrag(pointerId),
      cancelTransformDrag: () => activeScene.cancelTransformDrag(),
      remove: removeSelected,
      cancel: () => activeScene.cancelInteraction(),
      setOrbitEnabled: (enabled) => activeScene.setOrbitEnabled(enabled),
      feedback: (action) => { feedback.textContent = action.message; },
    });
    overlay = activeOverlay;
    let lastActionResult = activeScene.interactionSnapshot().lastActionResult;
    cleanups.push(activeScene.onInteractionChange((snapshot) => {
      activeOverlay.update(snapshot);
      if (!document.documentElement.dataset.exporting) generateButton.disabled = snapshot.failed === true || snapshot.dragPreview !== null;
      if (snapshot.failed) {
        sceneFailed = true;
        list.querySelectorAll<HTMLButtonElement>('[data-use]').forEach(button => { button.disabled = true; });
        refreshControls();
      }
      if (snapshot.lastActionResult !== lastActionResult) {
        lastActionResult = snapshot.lastActionResult;
        if (lastActionResult) feedback.textContent = lastActionResult.message;
      }
      if (snapshot.selected) feedback.textContent ||= `${snapshot.selected.id} selezionata.`;
    }));
    listenWindow('keydown', (event) => {
      if (event.key !== 'Escape') return;
      activeOverlay.cancel();
      activeScene.cancelInteraction();
      activeScene.clearSelection();
      feedback.textContent = 'Interazione annullata e presa deselezionata.';
    });
    listenWindow('blur', () => {
      activeOverlay.cancel();
      activeScene.cancelInteraction();
    });
  }

  /** Bootstrap asincrono: configurazione, scena, via, ripristino, ombre e catalogo. */
  async function initialize(): Promise<void> {
    // Dati della via in parallelo al caricamento della parete; i rifiuti sono gestiti piu avanti.
    const routeLoading = Promise.all([fetchRoute(target.routeId), fetchRevision(target.routeId, target.revision)]);
    const placedLoading = routeLoading.then(([detail]) => fetchPlacedHolds(detail.zoneId, detail.id));
    routeLoading.catch(() => undefined);
    placedLoading.catch(() => undefined);
    try {
      const physicsConfig = await loadPhysicsConfig();
      if (disposed) return;
      // Il catalogo non blocca la parete: un suo errore viene mostrato nel pannello a scena pronta.
      const catalogLoading = catalog.loadManifest().then(() => undefined, (error: unknown) => {
        catalogError = reporter.report(error, 'Catalog', 'Impossibile caricare il catalogo delle prese.');
      });
      const createdScene = await createWallScene(viewport, status, physicsConfig,
        error => { feedback.textContent = reporter.report(error, 'Scene'); });
      if (disposed) {
        createdScene.dispose();
        return;
      }
      scene = createdScene;
      await catalogLoading;
      if (disposed) return;
      manifest = catalogError === null ? await catalog.loadManifest() : [];

      let loaded: [RouteDetail, Revision];
      try {
        loaded = await routeLoading;
      } catch (error) {
        if (disposed) return;
        const message = toAppError(error, 'Impossibile caricare la via.').publicMessage;
        if (httpStatusOf(error) !== 404) reporter.report(error, 'RouteLoad');
        status.textContent = 'Via non disponibile';
        status.dataset.state = 'error';
        catalogEyebrow.textContent = 'Via';
        catalogTitle.textContent = 'Via non disponibile';
        list.replaceChildren(el('p', { className: 'catalog-empty', text: message }));
        count.textContent = '0';
        scene.setReadOnly(true);
        showNotice('error', 'Impossibile aprire la via', message);
        return;
      }
      if (disposed) return;
      [route, revision] = loaded;
      version = revision.version;
      renderRouteData(route);
      revisionLabel.textContent = `Revisione ${revision.number}`;
      statusBadge.textContent = STATUS_LABELS[revision.status];
      statusBadge.dataset.status = revision.status;

      editable = revision.status === 'InCorso';
      let restoreBlocked = false;
      if (revision.holds.length > 0 && catalogError !== null) {
        restoreBlocked = true;
        showNotice('error', 'Prese della via non disponibili',
          'Il catalogo delle prese non e stato caricato: la via e aperta in sola lettura. Ricarica la pagina per riprovare.');
      }
      if (!editable || restoreBlocked) scene.setReadOnly(true);
      if (!restoreBlocked) {
        const result = await scene.restoreState({ camera: revision.camera, holds: revision.holds }, manifest);
        if (disposed) return;
        result.restored.forEach((id) => catalog.use(id));
        skippedHolds = [...result.skipped];
        if (skippedHolds.length > 0) {
          showNotice('warning', 'Prese non caricate',
            editable
              ? 'Queste prese della via non sono disponibili nel catalogo o non sono caricabili. Salvando la via verranno tolte:'
              : 'Queste prese della via non sono disponibili nel catalogo o non sono caricabili:',
            skippedHolds, 'skipped');
        }
      }
      editable = editable && !restoreBlocked;
      workspace.dataset.readOnly = String(!editable);
      saveButton.hidden = !editable;
      completeButton.hidden = !editable;
      // Riapertura ammessa solo prima del montaggio, quindi solo per una revisione completata.
      reopenButton.hidden = revision.status !== 'Completata';

      try {
        ghostsReliable = await loadGhosts(await placedLoading);
      } catch (error) {
        if (disposed) return;
        reporter.report(error, 'RouteGhosts', 'Impossibile caricare le prese delle altre vie.');
        ghostButton.title = 'Ombre delle altre vie non disponibili.';
      }
      if (disposed) return;
      setGhostsVisible(readGhostPreference(preferences));
      cleanups.push(scene.onGhostConflictsChange(renderConflicts));

      wireScene(scene);
      if (editable) {
        await renderCatalog();
        if (disposed) return;
        if (catalogError === null) await catalog.watchReadiness(renderCatalog);
      } else {
        renderReadOnlyPanel(revision);
      }
      if (disposed) return;
      const activeTracker = new UnsavedTracker(scene.changeCount(), !editable);
      tracker = activeTracker;
      cleanups.push(scene.onChange((changeCount) => {
        activeTracker.update(changeCount);
        refreshControls();
      }));
      generateButton.disabled = false;
      const flash = context.takeFlash();
      if (flash) feedback.textContent = flash;
      refreshControls();
      workspace.dataset.editorState = 'ready';
    } catch (error) {
      if (disposed) return;
      status.textContent = 'Impossibile inizializzare l’applicazione.';
      status.dataset.state = 'error';
      feedback.textContent = reporter.report(error, 'Bootstrap', 'Impossibile inizializzare applicazione.');
      workspace.dataset.editorState = 'error';
      await catalog.dispose();
    }
  }

  void initialize();

  return {
    dispose: () => {
      if (disposed) return;
      disposed = true;
      for (const cleanup of cleanups.reverse()) {
        try { cleanup(); } catch { /* Prosegue il rilascio delle altre risorse. */ }
      }
      cleanups.length = 0;
      try { overlay?.cancel(); } catch { /* La scena puo essere gia guasta. */ }
      details.close();
      scene?.dispose();
      scene = null;
      void catalog.dispose();
      delete document.documentElement.dataset.exporting;
    },
    canLeave: async () => {
      if (!tracker?.dirty || disposed) return true;
      const choice = await choiceDialog({
        title: 'Modifiche non salvate',
        message: 'La via contiene modifiche non salvate. Cosa vuoi fare?',
        choices: [
          { key: 'stay', label: 'Resta nell\'editor', variant: 'secondary' },
          { key: 'discard', label: 'Esci senza salvare', variant: 'danger' },
          { key: 'save', label: 'Salva ed esci', variant: 'primary' },
        ],
      });
      if (choice === 'discard') return true;
      if (choice !== 'save' || busy) return false;
      busy = true;
      refreshControls();
      try {
        return await save();
      } finally {
        busy = false;
        if (!disposed) refreshControls();
      }
    },
    notify: (message) => { feedback.textContent = message; },
  };
}

/** Crea una card catalogo e avvia il caricamento cache della relativa preview. */
function createHoldCard(
  hold: HoldManifest,
  catalog: SessionCatalog,
  onUse: () => Promise<void>,
  onDetails: () => Promise<void>,
): HTMLElement {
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
  requiredElement<HTMLElement>(card, '[data-hold-title]').textContent = hold.id;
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
    image.alt = `Anteprima ${hold.id}`;
    image.loading = 'eager';
    preview.replaceChildren(image);
  });

  requiredElement<HTMLButtonElement>(card, '[data-use]').addEventListener('click', () => void onUse());
  requiredElement<HTMLButtonElement>(card, '[data-details]').addEventListener('click', () => void onDetails());
  return card;
}

// Markup statico dell'editor: nessun valore remoto, riempito poi via textContent.
const EDITOR_MARKUP = `
  <main class="workspace" aria-labelledby="page-title" data-editor data-editor-state="loading">
    <header class="topbar">
      <div class="topbar-title">
        <p class="eyebrow">Indoor climbing workspace</p>
        <h1 id="page-title">The Route Setter</h1>
        <p class="route-context">
          <span class="chain-badge" data-route-chain hidden></span>
          <span class="route-context-name" data-route-name>Caricamento via...</span>
          <button type="button" class="link-button" data-edit-route disabled>Dati via</button>
          <span data-revision-label></span>
          <span class="status-badge" data-revision-status></span>
          <span class="save-state" data-save-state="loading" aria-live="polite">Caricamento...</span>
          <span class="ghost-conflicts" data-ghost-conflicts data-count="0" aria-live="polite"></span>
          <span class="ghost-conflicts-hint" data-ghost-conflicts-hint hidden>Attiva «Mostra altre vie» per vederle in scena.</span>
        </p>
      </div>
      <nav class="topbar-actions" aria-label="Comandi tracciatura">
        <button type="button" class="secondary" data-exit>Torna alla zona</button>
        <button type="button" class="secondary" data-route-revisions>Revisioni</button>
        <button type="button" data-save disabled>Salva</button>
        <button type="button" class="secondary toggle" data-ghost-toggle aria-pressed="false" disabled>Mostra altre vie</button>
        <button type="button" class="secondary" data-complete disabled>Completa la via</button>
        <button type="button" class="secondary" data-reopen hidden disabled>Riapri</button>
        <button type="button" data-generate-image disabled>Genera immagine</button>
      </nav>
      <p class="scene-status" role="status" data-scene-status>Caricamento parete...</p>
    </header>
    <div class="workspace-body">
      <aside class="catalog" aria-labelledby="catalog-title">
        <div class="catalog-heading">
          <div>
            <p class="eyebrow" data-catalog-eyebrow>Asset locali</p>
            <h2 id="catalog-title">Catalogo prese</h2>
          </div>
          <span class="catalog-count" data-catalog-count>0</span>
        </div>
        <p class="catalog-feedback" data-catalog-feedback aria-live="polite"></p>
        <div class="catalog-list" data-catalog-list></div>
      </aside>
      <section class="viewport" aria-label="Scena tridimensionale della parete" data-viewport>
        <section class="route-notice" data-route-notice aria-live="polite" hidden>
          <header>
            <strong data-notice-title></strong>
            <button type="button" class="icon-button" data-close-notice aria-label="Chiudi avviso">×</button>
          </header>
          <p data-notice-message></p>
          <ul data-notice-items hidden></ul>
        </section>
      </section>
    </div>
  </main>
  <dialog class="details-dialog" data-details-dialog aria-labelledby="details-title">
    <header>
      <div>
        <p class="eyebrow">Anteprima 3D</p>
        <h2 id="details-title" data-details-title>Dettagli presa</h2>
      </div>
      <button type="button" class="icon-button" data-close-details aria-label="Chiudi dettagli">×</button>
    </header>
    <div class="details-viewport" data-details-viewport></div>
  </dialog>
`;
