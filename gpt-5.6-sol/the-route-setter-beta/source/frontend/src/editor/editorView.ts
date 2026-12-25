import { fetchHoldManifest, holdDisplayName, routeHoldEndpoints, type HoldManifest } from '../api/holdApi';
import { fetchHoldSet, type HoldSet } from '../api/holdSetApi';
import { fetchHoldUsage, isPlaced, type HoldUsage } from '../api/holdUsageApi';
import { httpStatusOf } from '../api/http';
import {
  changeRevisionStatus,
  createRevision,
  deleteRevision,
  deleteRoute,
  fetchPlacedHolds,
  fetchRevision,
  fetchRoute,
  saveRevisionContent,
  updateRoute,
  uploadRevisionPreview,
  MAX_CHAIN_NUMBER_LENGTH,
  type PlacedHoldsEntry,
  type Revision,
  type RevisionSummary,
  type RouteDetail,
} from '../api/routeApi';
import { choiceDialog, confirmDialog } from '../app/dialogs';
import { button, createColorSwatch, el, plural, requiredElement } from '../app/dom';
import { chainLabel, editorRevisionOf, revisionActions, routeActions, STATUS_LABELS, type ActionRule } from '../app/statusRules';
import { UnsavedTracker } from '../app/unsavedTracker';
import type { AppView, ViewContext } from '../app/view';
import { createHoldDetailsDialog, HoldDetailsModal } from '../catalog/holdDetailsModal';
import { SessionCatalog } from '../catalog/sessionCatalog';
import { loadPhysicsConfig } from '../config/physicsConfig';
import { toAppError } from '../errors/AppError';
import { downloadGuideImage } from '../export/guideImage';
import { HoldOverlay } from '../interaction/holdOverlay';
import type { GhostConflict } from '../routes/routeTypes';
import { createWallScene, type WallSceneController } from '../scene/wallScene';
import {
  buildRevisionComparison,
  missingHoldIds,
  toRevisionOverlay,
  type RevisionComparisonEntry,
} from './revisionComparison';
import type { RevisionOverlaySkippedHold } from '../routes/routeTypes';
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
 * pannello laterale con dati e azioni di stato della via, confronto con le altre revisioni,
 * passaggio a Completata e riapertura di una revisione completata.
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
  const panelCollapse = requiredElement<HTMLButtonElement>(root, '[data-route-panel-collapse]');
  const panelContent = requiredElement<HTMLElement>(root, '[data-route-panel-content]');
  const workspaceBody = requiredElement<HTMLElement>(root, '[data-workspace-body]');
  const routePanel = requiredElement<HTMLElement>(root, '[data-route-panel]');
  const routeForm = requiredElement<HTMLFormElement>(root, '[data-route-form]');
  const routeNameInput = requiredElement<HTMLInputElement>(routeForm, 'input[name="name"]');
  const routeChainInput = requiredElement<HTMLInputElement>(routeForm, 'input[name="chainNumber"]');
  const routeDescriptionInput = requiredElement<HTMLTextAreaElement>(routeForm, 'textarea[name="description"]');
  const routeFormError = requiredElement<HTMLElement>(routeForm, '[data-route-form-error]');
  const saveRouteButton = requiredElement<HTMLButtonElement>(routeForm, '[data-save-route]');
  const routePanelStatus = requiredElement<HTMLElement>(root, '[data-route-panel-status]');
  const routeActionsBox = requiredElement<HTMLElement>(root, '[data-route-actions]');
  const routeActionsNote = requiredElement<HTMLElement>(root, '[data-route-actions-note]');
  const legend = requiredElement<HTMLElement>(root, '[data-revision-legend]');
  const routeChain = requiredElement<HTMLElement>(root, '[data-route-chain]');
  const ghostButton = requiredElement<HTMLButtonElement>(root, '[data-ghost-toggle]');
  const routeName = requiredElement<HTMLElement>(root, '[data-route-name]');
  const revisionLabel = requiredElement<HTMLElement>(root, '[data-revision-label]');
  const statusBadge = requiredElement<HTMLElement>(root, '[data-revision-status]');
  const saveState = requiredElement<HTMLElement>(root, '[data-save-state]');
  const conflictCounter = requiredElement<HTMLElement>(root, '[data-ghost-conflicts]');
  const conflictHint = requiredElement<HTMLElement>(root, '[data-ghost-conflicts-hint]');
  const notice = requiredElement<HTMLElement>(root, '[data-route-notice]');
  const sharedHoldNotice = requiredElement<HTMLElement>(root, '[data-shared-hold-notice]');
  const routeSet = requiredElement<HTMLElement>(root, '[data-route-set]');
  const routePanelSet = requiredElement<HTMLElement>(root, '[data-route-panel-set]');
  const detailsDialog = createHoldDetailsDialog();
  root.append(detailsDialog);
  const details = new HoldDetailsModal(detailsDialog);
  const preferences = browserPreferenceStorage();

  let disposed = false;
  let scene: WallSceneController | null = null;
  let overlay: HoldOverlay | null = null;
  let route: RouteDetail | null = null;
  let revision: Revision | null = null;
  let version = 0;
  let editable = false;
  let tracker: UnsavedTracker | null = null;
  /** Catalogo del set della via: creato quando la via e stata letta. */
  let catalog: SessionCatalog | null = null;
  let holdSet: HoldSet | null = null;
  let manifest: readonly HoldManifest[] = [];
  /** Prese del set presenti in altre vie: usate se completate o montate, altrimenti solo in lavorazione. */
  let otherUsages: readonly HoldUsage[] = [];
  /** Cataloghi delle altre vie, per mostrare i nomi delle loro prese. */
  let ghostManifests = new Map<string, readonly HoldManifest[]>();
  let catalogError: string | null = null;
  let skippedHolds: string[] = [];
  let ghostsVisible = false;
  let ghostsReliable = false;
  let busy = false;
  let sceneFailed = false;
  /** Confronto con le altre revisioni attivo: la scena e solo da guardare. */
  let comparing = false;
  /** Revisioni caricate per il confronto, dalla piu recente; se ne mostra una alla volta. */
  let comparisonEntries: RevisionComparisonEntry[] = [];
  /** Revisione mostrata nel confronto e contatore che rende obsolete le scelte precedenti. */
  let comparedRevision: number | null = null;
  let comparisonRequest = 0;
  /** Uscita gia decisa (via o revisione eliminata): nessuna conferma per modifiche ormai inutili. */
  let leaveWithoutPrompt = false;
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
  revisionsButton.addEventListener('click', () => void toggleComparison());
  panelCollapse.addEventListener('click', () => setRoutePanelExpanded(panelContent.hidden));
  routeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void runExclusive(saveRouteData);
  });
  routeForm.addEventListener('input', () => {
    routeFormError.textContent = '';
    routeNameInput.removeAttribute('aria-invalid');
    refreshControls();
  });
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

  /** Nome leggibile di una presa della via o, con `ghostRouteId`, di un'altra via: gli id si ripetono fra i set. */
  function nameOf(holdId: string, ghostRouteId?: string): string {
    const holds = ghostRouteId === undefined ? manifest : ghostManifests.get(ghostRouteId) ?? manifest;
    const hold = holds.find((candidate) => candidate.id === holdId);
    return hold ? holdDisplayName(hold) : holdId;
  }

  /** Mostra il set della via nella barra superiore, nel pannello e come intestazione del catalogo. */
  function renderHoldSet(current: RouteDetail): void {
    const label = current.holdSetId === null ? 'Catalogo storico' : holdSet?.name ?? 'Set non disponibile';
    for (const target of [routeSet, routePanelSet]) {
      target.replaceChildren(...(holdSet ? [createColorSwatch(holdSet.color)] : []), el('span', { text: label }));
      target.hidden = false;
    }
    catalogEyebrow.textContent = label;
  }

  /** Rilegge le prese del set presenti in altre vie; un errore conserva l'ultimo elenco noto (il backend verifica comunque). */
  async function loadUsage(current: RouteDetail): Promise<void> {
    if (current.holdSetId === null) return;
    try {
      otherUsages = (await fetchHoldUsage(current.holdSetId)).filter((usage) => usage.routeId !== current.id);
    } catch (error) {
      const message = reporter.report(error, 'HoldUsage', 'Impossibile verificare le prese gia usate.');
      if (!disposed) feedback.textContent = message;
    }
  }

  /** Altra via, completata o montata, in cui la presa e gia usata. */
  function placedElsewhere(holdId: string): HoldUsage | undefined {
    return otherUsages.find((usage) => usage.holdId === holdId && isPlaced(usage));
  }

  /** Righe per le prese della via gia usate altrove. */
  function usedHoldProblems(holdIds: readonly string[]): string[] {
    return holdIds.flatMap((holdId) => {
      const usage = placedElsewhere(holdId);
      return usage ? [`${nameOf(holdId)}: gia usata nella via "${usage.routeName}" (${STATUS_LABELS[usage.status].toLowerCase()}).`] : [];
    });
  }

  /**
   * Avvisa, senza bloccare, se la presa selezionata e presente anche in altre vie.
   * Il riquadro e separato dagli avvisi di salvataggio e completamento, che restano visibili.
   */
  function warnSharedHold(holdId: string | null): void {
    const shared = holdId === null || !editable ? [] : otherUsages.filter((usage) => usage.holdId === holdId);
    sharedHoldNotice.hidden = shared.length === 0;
    if (holdId === null || shared.length === 0) return;
    const placed = shared.some(isPlaced);
    sharedHoldNotice.dataset.kind = placed ? 'error' : 'warning';
    requiredElement<HTMLElement>(sharedHoldNotice, '[data-shared-hold-title]').textContent =
      placed ? 'Presa gia usata in un\'altra via' : 'Possibile sovrapposizione con un\'altra via';
    requiredElement<HTMLElement>(sharedHoldNotice, '[data-shared-hold-message]').textContent = placed
      ? `${nameOf(holdId)} non e piu disponibile: finche resta in questa via non potrai completarla.`
      : `${nameOf(holdId)} e gia inserita in un'altra via in lavorazione. Puoi usarla, ma restera alla prima via completata.`;
    const places = new Set(shared.map((usage) =>
      `Via "${usage.routeName}", zona "${usage.zoneName}" (${STATUS_LABELS[usage.status].toLowerCase()})`));
    requiredElement<HTMLElement>(sharedHoldNotice, '[data-shared-hold-items]').replaceChildren(...[...places].map((text) => el('li', { text })));
  }

  /**
   * Cataloghi dei set usati dalle altre vie. Un catalogo non leggibile resta vuoto: le sue prese risultano
   * saltate e la verifica delle compenetrazioni non e considerata affidabile.
   */
  async function loadGhostManifests(entries: readonly PlacedHoldsEntry[]): Promise<Map<string | null, readonly HoldManifest[]>> {
    const own = route?.holdSetId ?? null;
    const others = [...new Set(entries.map((entry) => entry.holdSetId))].filter((setId) => setId !== own);
    const loaded = await Promise.all(others.map(async (setId): Promise<[string | null, readonly HoldManifest[]]> => {
      try {
        return [setId, await fetchHoldManifest(routeHoldEndpoints(setId))];
      } catch (error) {
        reporter.report(error, 'RouteGhosts', 'Impossibile caricare le prese delle altre vie.');
        return [setId, []];
      }
    }));
    return new Map(loaded);
  }

  /** Allinea indicatore di salvataggio e pulsanti allo stato corrente. */
  function refreshControls(): void {
    const snapshot = tracker?.snapshot();
    saveState.dataset.saveState = snapshot?.state ?? 'loading';
    saveState.textContent = snapshot?.label ?? 'Caricamento...';
    const ready = scene !== null && !sceneFailed && tracker !== null;
    saveButton.disabled = !ready || !editable || busy || comparing;
    completeButton.disabled = !ready || !editable || busy || comparing;
    reopenButton.disabled = !ready || busy || comparing;
    const otherRevisions = route ? route.revisions.length - 1 : 0;
    revisionsButton.disabled = !comparing && (!ready || busy || otherRevisions === 0 || catalogError !== null);
    revisionsButton.title = otherRevisions === 0
      ? 'La via ha una sola revisione.'
      : catalogError !== null ? 'Revisioni non confrontabili: catalogo delle prese non caricato.' : '';
    saveRouteButton.disabled = route === null || busy || !routeFormChanged();
    routeActionsBox.querySelectorAll<HTMLButtonElement>('button').forEach((action) => {
      action.disabled = busy || action.dataset.ruleAllowed !== 'true';
    });
    ghostButton.disabled = !ready || busy;
  }

  /**
   * Espande o comprime il pannello laterale dei dati della via: non si chiude mai,
   * compresso resta una barra stretta da cui riespanderlo. Espanso all'apertura dell'editor.
   */
  function setRoutePanelExpanded(expanded: boolean): void {
    panelContent.hidden = !expanded;
    routePanel.dataset.state = expanded ? 'expanded' : 'collapsed';
    workspaceBody.dataset.panelState = expanded ? 'open' : 'collapsed';
    panelCollapse.setAttribute('aria-expanded', String(expanded));
    panelCollapse.setAttribute('aria-label', expanded ? 'Comprimi i dati della via' : 'Espandi i dati della via');
    panelCollapse.textContent = expanded ? '›' : '‹';
  }

  /** Indica se il modulo dei dati contiene valori diversi da quelli salvati. */
  function routeFormChanged(): boolean {
    if (!route) return false;
    return routeNameInput.value.trim() !== route.name
      || routeChainInput.value.trim() !== route.chainNumber
      || routeDescriptionInput.value.trim() !== route.description;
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
    const ghosts = toGhostRoutes(entries, route.id, await loadGhostManifests(entries));
    if (disposed || !scene) return false;
    ghostManifests = new Map(ghosts.map((ghost) => [ghost.routeId, ghost.manifest ?? manifest]));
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
        skipped.map((hold) => `${nameOf(hold.holdId, hold.routeId)} (via "${hold.routeName}")`), 'ghost-skipped');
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
        details: skippedHolds.map((id) => nameOf(id)),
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
            completionProblems([], conflicts, nameOf), 'save-conflicts');
        }
      }
    } catch (error) {
      reporter.report(error, 'RoutePreview', 'Impossibile aggiornare la miniatura della via.');
      if (!disposed) {
        showNotice('warning', 'Via salvata',
          'Le prese sono state salvate, ma la miniatura non e stata aggiornata. Verra rigenerata al prossimo salvataggio.'
            + (conflicts.length > 0 ? ` ${conflictWarning}` : ''),
          completionProblems([], conflicts, nameOf), 'preview-error');
      }
    }
    return true;
  }

  /** Salva, verifica prese sganciate e compenetrazioni con le altre vie, poi chiede Completata. */
  async function complete(): Promise<void> {
    if (!scene || !route) return;
    if (!(await save()) || disposed) return;
    await loadUsage(route);
    if (disposed) return;
    void renderCatalog();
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
    const used = usedHoldProblems(scene.exportState().holds.map((hold) => hold.holdId));
    if (conflicts.length > 0 || detached.length > 0 || used.length > 0) {
      if (conflicts.length > 0) setGhostsVisible(true);
      showNotice('error', 'Impossibile completare la via',
        'La via e salvata ma resta in corso. Correggi questi punti e riprova:',
        [...used, ...completionProblems(detached, conflicts, nameOf)], 'complete-blocked');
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

  /** Salva nome (obbligatorio), numero della catena e descrizione dal pannello, senza toccare la scena. */
  async function saveRouteData(): Promise<void> {
    if (!route) return;
    const values = {
      name: routeNameInput.value.trim(),
      chainNumber: routeChainInput.value.trim(),
      description: routeDescriptionInput.value.trim(),
    };
    if (!values.name) {
      routeFormError.textContent = 'Il nome della via e obbligatorio.';
      routeNameInput.setAttribute('aria-invalid', 'true');
      routeNameInput.focus();
      return;
    }
    try {
      const updated = await updateRoute(route.id, values);
      if (disposed) return;
      route = updated;
      renderRouteData(updated, true);
      feedback.textContent = 'Dati della via salvati.';
    } catch (error) {
      if (!disposed) routeFormError.textContent = actionMessage(error, 'Impossibile aggiornare la via.');
    }
  }

  /** Mostra nome e catena nella barra superiore e, se richiesto, riallinea il modulo del pannello. */
  function renderRouteData(current: RouteDetail, resetForm: boolean): void {
    routeName.textContent = current.name;
    const chain = chainLabel(current.chainNumber);
    routeChain.textContent = chain ?? '';
    routeChain.hidden = chain === null;
    if (resetForm) {
      routeNameInput.value = current.name;
      routeChainInput.value = current.chainNumber;
      routeDescriptionInput.value = current.description;
    }
  }

  /** Messaggio per l'utente: i rifiuti previsti dal server sono mostrati, gli altri guasti anche registrati. */
  function actionMessage(error: unknown, fallback: string): string {
    const status = httpStatusOf(error);
    return status === 400 || status === 404 || status === 409
      ? toAppError(error, fallback).publicMessage
      : reporter.report(error, 'RouteAction', fallback);
  }

  /** Stato della via e azioni ammesse per la revisione aperta nell'editor (Monta, Smonta, revisioni, eliminazioni). */
  function renderRouteActions(current: RouteDetail): void {
    const summary = current.revisions.find((candidate) => candidate.number === target.revision);
    const open = current.openRevision;
    routePanelStatus.replaceChildren(
      el('span', { text: 'Stato della via:' }),
      el('span', { className: 'status-badge', text: STATUS_LABELS[current.status], dataset: { status: current.status } }),
    );
    if (open) {
      routePanelStatus.append(el('span', { className: 'card-meta', text: `revisione ${open.number} ${STATUS_LABELS[open.status].toLowerCase()}` }));
    }
    routePanelStatus.dataset.routeStatus = current.status;
    routeActionsBox.replaceChildren();
    const notes: string[] = [];
    if (summary) {
      const rules = revisionActions(current, summary);
      if (rules.mount.allowed) routeActionsBox.append(ruleButton('Monta', rules.mount, () => void runExclusive(() => mount(summary)), 'primary', { mount: '' }));
      if (summary.status === 'Montata') {
        const routeRules = routeActions(current);
        routeActionsBox.append(
          ruleButton('Crea nuova revisione', routeRules.createRevision, () => void runExclusive(newRevision), 'primary', { createRevision: '' }),
          ruleButton('Smonta', rules.unmount, () => void runExclusive(() => unmount(summary)), 'danger', { unmount: '' }),
        );
      }
      if (rules.remove.allowed) {
        routeActionsBox.append(ruleButton('Elimina revisione', rules.remove, () => void runExclusive(() => removeRevision(summary)), 'danger', { deleteRevision: '' }));
      }
      if (summary.status === 'InCorso') notes.push('Per montarla completa prima la via con «Completa la via».');
      if (summary.status === 'Smontata') notes.push('Revisione smontata: resta solo come storico.');
    }
    const removeRule = routeActions(current).remove;
    routeActionsBox.append(ruleButton('Elimina via', removeRule, () => void runExclusive(removeRoute), 'danger', { deleteRoute: '' }));
    routeActionsNote.textContent = notes.join(' ');
    routeActionsNote.hidden = notes.length === 0;
  }

  /** Pulsante di azione abilitato dalla regola; se negata ne mostra il motivo come suggerimento. */
  function ruleButton(
    label: string,
    rule: ActionRule,
    onClick: () => void,
    variant: 'primary' | 'secondary' | 'danger',
    dataset: Record<string, string>,
  ): HTMLButtonElement {
    return button(label, onClick, {
      variant,
      disabled: !rule.allowed,
      title: rule.reason ?? undefined,
      dataset: { ...dataset, ruleAllowed: String(rule.allowed) },
    });
  }

  /** Mostra l'esito negativo di un'azione di stato nell'avviso della scena. */
  function showActionError(title: string, error: unknown, fallback: string): void {
    if (!disposed) showNotice('error', title, actionMessage(error, fallback), [], 'route-action-error');
  }

  /** Monta la revisione completata dopo conferma; la precedente montata diventa storica. */
  async function mount(summary: RevisionSummary): Promise<void> {
    if (!route) return;
    const mounted = route.revisions.find((candidate) => candidate.status === 'Montata');
    const confirmed = await confirmDialog({
      title: `Montare la revisione ${summary.number}?`,
      message: mounted
        ? `La revisione ${mounted.number} ora montata diventera storica: restera solo visualizzabile. La revisione montata non sara piu modificabile: per cambiarla si crea una nuova revisione.`
        : 'La revisione montata non sara piu modificabile: per cambiarla si crea una nuova revisione.',
      confirmLabel: 'Monta',
    });
    if (!confirmed || disposed) return;
    try {
      await changeRevisionStatus(target.routeId, summary.number, 'Montata', version);
    } catch (error) {
      showActionError('Impossibile montare la revisione', error, 'Impossibile montare la revisione.');
      return;
    }
    if (!disposed) context.navigate({ view: 'editor', routeId: target.routeId, revision: summary.number }, { force: true, flash: `Revisione ${summary.number} montata.` });
  }

  /** Smonta la via dopo conferma: resta solo come storico. */
  async function unmount(summary: RevisionSummary): Promise<void> {
    const confirmed = await confirmDialog({
      title: 'Smontare la via?',
      message: 'La via smontata resta solo come storico: non si potranno creare nuove revisioni.',
      confirmLabel: 'Smonta',
      danger: true,
    });
    if (!confirmed || disposed) return;
    try {
      await changeRevisionStatus(target.routeId, summary.number, 'Smontata', version);
    } catch (error) {
      showActionError('Impossibile smontare la via', error, 'Impossibile smontare la via.');
      return;
    }
    if (!disposed) context.navigate({ view: 'editor', routeId: target.routeId, revision: summary.number }, { force: true, flash: 'Via smontata: resta solo come storico.' });
  }

  /** Crea una nuova revisione dalla montata e la apre modificabile. */
  async function newRevision(): Promise<void> {
    try {
      const created = await createRevision(target.routeId);
      if (!disposed) {
        context.navigate({ view: 'editor', routeId: target.routeId, revision: created.number },
          { flash: `Revisione ${created.number} creata dalla revisione montata.` });
      }
    } catch (error) {
      showActionError('Impossibile creare la nuova revisione', error, 'Impossibile creare la nuova revisione.');
    }
  }

  /** Elimina la revisione aperta dopo conferma e apre la revisione che resta corrente. */
  async function removeRevision(summary: RevisionSummary): Promise<void> {
    const confirmed = await confirmDialog({
      title: `Eliminare la revisione ${summary.number}?`,
      message: 'Le modifiche di questa revisione andranno perse; la revisione montata resta invariata.',
      confirmLabel: 'Elimina revisione',
      danger: true,
    });
    if (!confirmed || disposed) return;
    let next: number;
    try {
      await deleteRevision(target.routeId, summary.number);
      next = editorRevisionOf(await fetchRoute(target.routeId));
    } catch (error) {
      showActionError('Impossibile eliminare la revisione', error, 'Impossibile eliminare la revisione.');
      return;
    }
    if (disposed) return;
    leaveWithoutPrompt = true;
    context.navigate({ view: 'editor', routeId: target.routeId, revision: next }, { flash: `Revisione ${summary.number} eliminata.` });
  }

  /** Elimina la via (mai montata) dopo conferma e torna alla zona. */
  async function removeRoute(): Promise<void> {
    if (!route) return;
    const current = route;
    const confirmed = await confirmDialog({
      title: 'Eliminare la via?',
      message: `La via "${current.name}" e tutte le sue revisioni verranno eliminate definitivamente.`,
      confirmLabel: 'Elimina via',
      danger: true,
    });
    if (!confirmed || disposed) return;
    try {
      await deleteRoute(current.id);
    } catch (error) {
      showActionError('Impossibile eliminare la via', error, 'Impossibile eliminare la via.');
      return;
    }
    if (disposed) return;
    leaveWithoutPrompt = true;
    context.navigate({ view: 'zone', zoneId: current.zoneId }, { flash: `Via "${current.name}" eliminata.` });
  }

  /** Attiva o chiude il confronto con le altre revisioni della via. */
  async function toggleComparison(): Promise<void> {
    if (comparing) {
      stopComparison();
      return;
    }
    if (!scene || !route || busy) return;
    const activeScene = scene;
    const currentRoute = route;
    const others = currentRoute.revisions.filter((candidate) => candidate.number !== target.revision);
    if (others.length === 0) return;
    // Solo visualizzazione: selezione, trasformazioni e aggiunte sono sospese fino alla chiusura.
    comparing = true;
    activeScene.setReadOnly(true);
    workspace.dataset.comparing = 'true';
    revisionsButton.setAttribute('aria-pressed', 'true');
    legend.hidden = false;
    legend.dataset.state = 'loading';
    requiredElement<HTMLElement>(legend, '[data-legend-picker]').replaceChildren();
    requiredElement<HTMLElement>(legend, '[data-legend-items]').replaceChildren(el('li', { text: 'Caricamento revisioni...' }));
    requiredElement<HTMLElement>(legend, '[data-legend-skipped]').hidden = true;
    refreshControls();
    try {
      const revisions = await Promise.all(others.map((candidate) => fetchRevision(currentRoute.id, candidate.number)));
      if (disposed || !comparing) return;
      comparisonEntries = buildRevisionComparison(
        revisions.map((loaded) => ({ number: loaded.number, status: loaded.status, holds: loaded.holds })),
        activeScene.exportState().holds,
      );
      renderLegendPicker();
      // Si parte dalla revisione piu recente fra le altre; le altre si scelgono dalla legenda.
      await showComparedRevision(comparisonEntries[0].revision);
    } catch (error) {
      if (disposed || !comparing) return;
      stopComparison();
      showActionError('Impossibile mostrare le revisioni', error, 'Impossibile caricare le revisioni della via.');
    }
  }

  /**
   * Mostra in parete una sola revisione: le sue prese in posizione diversa con il suo colore, le prese
   * della via invariate in grigio e quelle che la revisione non ha (assenti o spostate) rosse a strisce.
   */
  async function showComparedRevision(revision: number): Promise<void> {
    const entry = comparisonEntries.find((candidate) => candidate.revision === revision);
    if (!scene || !comparing || !entry) return;
    const request = ++comparisonRequest;
    comparedRevision = revision;
    legend.dataset.state = 'loading';
    legend.dataset.comparedRevision = String(revision);
    updateLegendPicker();
    const skipped = await scene.setRevisionComparison([toRevisionOverlay(entry)], manifest, missingHoldIds(entry));
    if (disposed || !comparing || request !== comparisonRequest) return;
    renderLegend(entry, skipped);
  }

  /** Chiude il confronto: rimuove le prese delle revisioni e ripristina aspetto e modificabilita della via. */
  function stopComparison(): void {
    comparing = false;
    comparisonRequest += 1;
    comparisonEntries = [];
    comparedRevision = null;
    delete legend.dataset.comparedRevision;
    scene?.clearRevisionComparison();
    scene?.setReadOnly(!editable);
    delete workspace.dataset.comparing;
    revisionsButton.setAttribute('aria-pressed', 'false');
    legend.hidden = true;
    refreshControls();
  }

  /** Pulsanti della legenda per scegliere la revisione da confrontare, ciascuno con il colore della revisione. */
  function renderLegendPicker(): void {
    const picker = requiredElement<HTMLElement>(legend, '[data-legend-picker]');
    picker.replaceChildren(...comparisonEntries.map((entry) => {
      const swatch = el('span', { className: 'legend-swatch', attrs: { 'aria-hidden': 'true' } });
      swatch.style.backgroundColor = entry.cssColor;
      const choose = el('button', {
        className: 'legend-revision',
        attrs: { type: 'button', 'aria-pressed': 'false' },
        dataset: { legendRevision: String(entry.revision), legendColor: entry.cssColor },
      }, [swatch, el('span', { text: `Revisione ${entry.revision} · ${STATUS_LABELS[entry.status]}` })]);
      choose.addEventListener('click', () => {
        if (comparedRevision !== entry.revision) void showComparedRevision(entry.revision);
      });
      return choose;
    }));
    updateLegendPicker();
  }

  /** Evidenzia nella legenda la revisione mostrata in parete. */
  function updateLegendPicker(): void {
    legend.querySelectorAll<HTMLButtonElement>('[data-legend-revision]').forEach((choose) => {
      choose.setAttribute('aria-pressed', String(choose.dataset.legendRevision === String(comparedRevision)));
    });
  }

  /**
   * Legenda della revisione mostrata: prese della via invariate in grigio, prese della revisione in posizione
   * diversa con il suo colore, prese della via non presenti nella revisione in rosso a strisce.
   */
  function renderLegend(entry: RevisionComparisonEntry, skipped: readonly RevisionOverlaySkippedHold[]): void {
    legend.dataset.state = 'ready';
    const swatch = el('span', { className: 'legend-swatch', attrs: { 'aria-hidden': 'true' } });
    swatch.style.backgroundColor = entry.cssColor;
    const changed = entry.changedHolds.length;
    const missing = entry.missingHolds.length;
    const unchanged = Math.max(0, (scene?.exportState().holds.length ?? 0) - missing);
    requiredElement<HTMLElement>(legend, '[data-legend-items]').replaceChildren(
      el('li', { dataset: { legendCurrent: '' } }, [
        el('span', { className: 'legend-swatch legend-swatch-muted', attrs: { 'aria-hidden': 'true' } }),
        el('span', { className: 'legend-label', text: `Revisione ${target.revision} (in lavorazione)` }),
        el('span', { className: 'legend-meta', text: `${plural(unchanged, 'presa', 'prese')} nella stessa posizione, in grigio` }),
      ]),
      el('li', { dataset: { legendSelected: String(entry.revision), legendColor: entry.cssColor } }, [
        swatch,
        el('span', { className: 'legend-label', text: `Revisione ${entry.revision} · ${STATUS_LABELS[entry.status]}` }),
        el('span', {
          className: 'legend-meta',
          text: changed === 0 ? 'nessuna presa in posizione diversa' : `${plural(changed, 'presa', 'prese')} in posizione diversa`,
        }),
      ]),
      el('li', { dataset: { legendMissing: String(missing) } }, [
        el('span', { className: 'legend-swatch legend-swatch-missing', attrs: { 'aria-hidden': 'true' } }),
        el('span', { className: 'legend-label', text: `Non presenti nella revisione ${entry.revision}` }),
        el('span', {
          className: 'legend-meta',
          text: missing === 0
            ? 'nessuna presa: rosso a strisce'
            : `${plural(missing, 'presa', 'prese')} della revisione ${target.revision} ${missing === 1 ? 'assente o spostata' : 'assenti o spostate'}: rosso a strisce`,
        }),
      ]),
    );
    const skippedBox = requiredElement<HTMLElement>(legend, '[data-legend-skipped]');
    skippedBox.hidden = skipped.length === 0;
    skippedBox.textContent = skipped.length === 0 ? '' : `Prese non mostrate: ${skipped.map((hold) => nameOf(hold.holdId)).join(', ')}.`;
  }

  /** Mostra le prese della via in sola lettura al posto del catalogo. */
  function renderReadOnlyPanel(current: Revision): void {
    catalogEyebrow.textContent = 'Sola lettura';
    catalogTitle.textContent = 'Prese della via';
    count.textContent = String(current.holds.length);
    const explanation = current.status === 'Montata'
      ? 'Revisione montata: per modificarla crea una nuova revisione dal pannello della via o dalla scheda della via.'
      : current.status === 'Completata'
        ? 'Revisione completata: per modificarla usa «Riapri».'
        : current.status === 'Smontata'
          ? 'Revisione storica: resta solo visualizzabile.'
          : 'Le prese della via non sono modificabili in questa sessione.';
    list.replaceChildren(
      el('p', { className: 'catalog-empty', text: explanation, dataset: { readonlyNote: '' } }),
      ...current.holds.map((hold) => el('div', { className: 'readonly-hold', dataset: { readonlyHold: hold.holdId } }, [
        el('span', { text: nameOf(hold.holdId) }),
        el('span', { className: 'collider-state', text: hold.physicalState === 'attached' ? 'Agganciata' : 'Non agganciata' }),
      ])),
    );
  }

  /** Disegna il catalogo delle prese disponibili, escluse quelle gia in scena. */
  async function renderCatalog(): Promise<void> {
    if (disposed || !scene || !catalog) return;
    if (catalogError !== null) {
      count.textContent = '0';
      list.innerHTML = '<p class="catalog-empty">Catalogo non disponibile: ricarica la pagina per riprovare.</p>';
      feedback.textContent = catalogError;
      return;
    }
    const activeScene = scene;
    const activeCatalog = catalog;
    const free = await activeCatalog.availableHolds();
    if (disposed) return;
    // Le prese gia in una via completata o montata non si possono usare: non compaiono nel catalogo.
    const holds = free.filter((hold) => !placedElsewhere(hold.id));
    const hiddenCount = free.length - holds.length;
    list.replaceChildren();
    count.textContent = holds.length.toString();
    if (holds.length === 0) {
      list.append(el('p', { className: 'catalog-empty', text: hiddenCount > 0 ? 'Nessun\'altra presa disponibile.' : 'Tutte le prese sono in scena.' }));
    }
    if (hiddenCount > 0) {
      list.append(el('p', {
        className: 'catalog-hidden-note',
        text: `${plural(hiddenCount, 'presa non mostrata: e gia usata', 'prese non mostrate: sono gia usate')} in altre vie.`,
        dataset: { catalogHiddenHolds: String(hiddenCount) },
      }));
    }

    holds.forEach((hold) => {
      list.append(createHoldCard(
        hold,
        activeCatalog,
        async () => {
          // Durante il confronto fra revisioni la via e solo da guardare.
          if (comparing || !activeCatalog.use(hold.id)) {
            return;
          }
          feedback.textContent = `Caricamento ${holdDisplayName(hold)}...`;
          list.querySelector<HTMLElement>(`[data-hold-id="${CSS.escape(hold.id)}"]`)?.remove();
          count.textContent = String(Math.max(0, Number(count.textContent) - 1));
          if (route) await loadUsage(route);
          if (disposed) return;
          const usedBy = placedElsewhere(hold.id);
          if (usedBy) {
            // Un'altra sessione ha completato nel frattempo una via con questa presa.
            activeCatalog.release(hold.id);
            await renderCatalog();
            feedback.textContent = `${holdDisplayName(hold)} non e piu disponibile: e usata nella via "${usedBy.routeName}".`;
            return;
          }
          if (Number(count.textContent) === 0) await renderCatalog();
          try {
            await activeScene.addHold(hold);
            if (!disposed) feedback.textContent = `${holdDisplayName(hold)} aggiunta alla scena.`;
          } catch (error) {
            activeCatalog.release(hold.id);
            if (disposed) return;
            feedback.textContent = reporter.report(error, 'HoldPlacement', 'Impossibile aggiungere la presa.');
            await renderCatalog();
          }
        },
        async () => {
          feedback.textContent = `Apertura dettagli ${holdDisplayName(hold)}...`;
          try {
            await details.open(hold, { setName: holdSet?.name, setColor: holdSet?.color });
            feedback.textContent = '';
          } catch (error) {
            feedback.textContent = reporter.report(error, 'HoldDetails', 'Impossibile mostrare i dettagli.');
          }
        },
      ));
    });
  }

  /** Collega overlay, comandi della scena e listener globali dell'editor. */
  function wireScene(activeScene: WallSceneController, activeCatalog: SessionCatalog): void {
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
      activeCatalog.release(selectedId);
      feedback.textContent = `${nameOf(selectedId)} riportata nel catalogo.`;
      void renderCatalog();
    };
    const showSelectedDetails = async (): Promise<void> => {
      const selectedId = activeScene.selectedHoldId();
      if (!selectedId) return;
      const hold = (await activeCatalog.loadManifest()).find((candidate) => candidate.id === selectedId);
      if (!hold) {
        feedback.textContent = 'Dettagli della presa non disponibili.';
        return;
      }
      feedback.textContent = `Apertura dettagli ${holdDisplayName(hold)}...`;
      try {
        await details.open(hold, { setName: holdSet?.name, setColor: holdSet?.color });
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
    let lastSelectedId: string | null = null;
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
      const selectedId = snapshot.selected?.id ?? null;
      if (selectedId !== lastSelectedId) {
        lastSelectedId = selectedId;
        warnSharedHold(selectedId);
      }
      if (snapshot.selected) feedback.textContent ||= `${nameOf(snapshot.selected.id)} selezionata.`;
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
      // Con la via non leggibile non c'e un set da caricare: l'errore e mostrato piu avanti da routeLoading.
      const catalogLoading = routeLoading.then(async ([detail]) => {
        if (disposed) return;
        const setLoading = detail.holdSetId === null ? null : fetchHoldSet(detail.holdSetId).catch((error: unknown) => {
          reporter.report(error, 'Catalog', 'Impossibile caricare il set di prese.');
          return null;
        });
        const created = new SessionCatalog(routeHoldEndpoints(detail.holdSetId),
          error => { feedback.textContent = reporter.report(error, 'Catalog'); });
        catalog = created;
        const usageLoading = loadUsage(detail);
        try {
          manifest = await created.loadManifest();
        } catch (error) {
          catalogError = reporter.report(error, 'Catalog', 'Impossibile caricare il catalogo delle prese.');
        }
        holdSet = await setLoading;
        await usageLoading;
      }, () => undefined);
      const createdScene = await createWallScene(viewport, status, physicsConfig,
        error => { feedback.textContent = reporter.report(error, 'Scene'); });
      if (disposed) {
        createdScene.dispose();
        return;
      }
      scene = createdScene;
      await catalogLoading;
      if (disposed) return;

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
      // Assegnato da catalogLoading: il compilatore non segue le assegnazioni nelle callback.
      const activeCatalog = catalog as SessionCatalog | null;
      if (disposed || !activeCatalog) return;
      [route, revision] = loaded;
      version = revision.version;
      renderRouteData(route, true);
      renderRouteActions(route);
      renderHoldSet(route);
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
        result.restored.forEach((id) => activeCatalog.use(id));
        skippedHolds = [...result.skipped];
        if (skippedHolds.length > 0) {
          showNotice('warning', 'Prese non caricate',
            editable
              ? 'Queste prese della via non sono disponibili nel catalogo o non sono caricabili. Salvando la via verranno tolte:'
              : 'Queste prese della via non sono disponibili nel catalogo o non sono caricabili:',
            skippedHolds.map((id) => nameOf(id)), 'skipped');
        }
      }
      editable = editable && !restoreBlocked;
      workspace.dataset.readOnly = String(!editable);
      const alreadyUsed = editable ? usedHoldProblems(revision.holds.map((hold) => hold.holdId)) : [];
      if (alreadyUsed.length > 0 && notice.hidden) {
        showNotice('warning', 'Prese non piu disponibili',
          'Queste prese sono state usate da un\'altra via: sostituiscile prima di completare questa.', alreadyUsed, 'holds-used');
      }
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

      wireScene(scene, activeCatalog);
      if (editable) {
        await renderCatalog();
        if (disposed) return;
        if (catalogError === null) await activeCatalog.watchReadiness(renderCatalog);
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
      await catalog?.dispose();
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
      void catalog?.dispose();
      detailsDialog.remove();
      delete document.documentElement.dataset.exporting;
    },
    canLeave: async () => {
      if (leaveWithoutPrompt || !tracker?.dirty || disposed) return true;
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
  requiredElement<HTMLElement>(card, '[data-hold-title]').textContent = holdDisplayName(hold);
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
    image.alt = `Anteprima ${holdDisplayName(hold)}`;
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
          <span class="route-set" data-route-set hidden></span>
          <span data-revision-label></span>
          <span class="status-badge" data-revision-status></span>
          <span class="save-state" data-save-state="loading" aria-live="polite">Caricamento...</span>
          <span class="ghost-conflicts" data-ghost-conflicts data-count="0" aria-live="polite"></span>
          <span class="ghost-conflicts-hint" data-ghost-conflicts-hint hidden>Attiva «Mostra altre vie» per vederle in scena.</span>
        </p>
      </div>
      <nav class="topbar-actions" aria-label="Comandi tracciatura">
        <button type="button" class="secondary" data-exit>Torna alla zona</button>
        <button type="button" class="secondary toggle" data-route-revisions aria-pressed="false" disabled>Revisioni</button>
        <button type="button" data-save disabled>Salva struttura via</button>
        <button type="button" class="secondary toggle" data-ghost-toggle aria-pressed="false" disabled>Mostra altre vie</button>
        <button type="button" class="secondary" data-reopen hidden disabled>Riapri</button>
        <button type="button" data-generate-image disabled>Genera immagine</button>
      </nav>
      <p class="scene-status" role="status" data-scene-status>Caricamento parete...</p>
    </header>
    <div class="workspace-body" data-workspace-body data-panel-state="open">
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
        <section class="route-notice route-notice--shared-hold" data-shared-hold-notice aria-live="polite" hidden>
          <strong data-shared-hold-title></strong>
          <p data-shared-hold-message></p>
          <ul data-shared-hold-items></ul>
        </section>
        <section class="revision-legend" data-revision-legend aria-live="polite" aria-labelledby="revision-legend-title" hidden>
          <h2 id="revision-legend-title">Confronto revisioni</h2>
          <p class="legend-hint">Una revisione alla volta: scegli quale confrontare con quella in lavorazione.</p>
          <div class="legend-picker" role="group" aria-label="Revisione da confrontare" data-legend-picker></div>
          <ul data-legend-items></ul>
          <p class="legend-skipped" data-legend-skipped hidden></p>
        </section>
      </section>
      <aside class="route-panel" id="route-panel" data-route-panel data-state="expanded" aria-labelledby="route-panel-title">
        <header class="route-panel-heading">
          <div class="route-panel-titles">
            <p class="eyebrow">Anagrafica</p>
            <h2 id="route-panel-title">Dati della via</h2>
          </div>
          <button type="button" class="icon-button" data-route-panel-collapse aria-expanded="true" aria-controls="route-panel-content" aria-label="Comprimi i dati della via">›</button>
        </header>
        <div class="route-panel-content" id="route-panel-content" data-route-panel-content>
        <p class="route-panel-set"><span>Set di prese</span><span class="route-set" data-route-panel-set hidden></span></p>
        <form class="app-form route-data-form" data-route-form novalidate>
          <label>Nome <input type="text" name="name" maxlength="80" required autocomplete="off"></label>
          <label>Numero catena <input type="text" name="chainNumber" maxlength="${MAX_CHAIN_NUMBER_LENGTH}" autocomplete="off"></label>
          <label>Descrizione <textarea name="description" maxlength="2000" rows="4"></textarea></label>
          <p class="form-error" data-route-form-error aria-live="assertive"></p>
          <button type="submit" data-save-route disabled>Salva dati</button>
        </form>
        <section class="route-panel-section" aria-labelledby="route-panel-state-title">
          <h3 id="route-panel-state-title">Stato</h3>
          <p class="route-panel-status" data-route-panel-status></p>
          <button type="button" class="route-panel-complete" data-complete disabled>Completa la via</button>
          <div class="route-panel-actions" data-route-actions></div>
          <p class="card-meta" data-route-actions-note hidden></p>
        </section>
        </div>
      </aside>
    </div>
  </main>
`;
