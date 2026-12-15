import { confirmDialog } from '../app/dialogs';
import { createColorSwatch, createElement, holdCountLabel, requiredElement } from '../app/dom';
import { setFlashNotice, type ViewContext } from '../app/router';
import { ViewErrors } from '../app/viewErrors';
import {
  fetchHoldReadiness, holdDisplayName, holdSetEndpoints, type HoldManifest, type HoldReadiness,
} from '../api/holdApi';
import {
  deleteHold, fetchHoldSet, fetchSetHolds, isNotFoundError, uploadHold, type HoldSet,
} from '../api/holdSetApi';
import { createHoldDetailsDialog, HoldDetailsModal } from '../catalog/holdDetailsModal';
import { checkGlbFile, holdNameFromFile } from '../holds/glbFile';
import { HoldThumbnailRenderer } from '../holds/holdThumbnail';
import { createPageShell, showFlash, showNotice, type PageShell } from './pageShell';
import { deleteSetFlow, editSetFlow } from './setActions';

/** Intervallo base del polling degli stati collider, in millisecondi. */
const POLL_INTERVAL_MS = 2000;
const POLL_MAX_INTERVAL_MS = 30_000;

/** Stato collider ancora in elaborazione sul backend. */
function isWaiting(hold: Pick<HoldManifest, 'colliderStatus'>): boolean {
  return hold.colliderStatus === 'Pending' || hold.colliderStatus === 'Missing';
}

/** Etichetta in italiano dello stato collider. */
export function colliderStatusLabel(status: HoldManifest['colliderStatus']): string {
  switch (status) {
    case 'Ready': return 'Pronto';
    case 'Failed': return 'Fallito';
    case 'Pending': return 'In elaborazione';
    case 'Missing': return 'In attesa';
  }
}

/** Monta il dettaglio di un set: miniature, upload dei GLB, modale 3D, eliminazione e stato collider. */
export function mountSetDetailView(root: HTMLElement, setId: string, context: ViewContext): () => void {
  const errors = new ViewErrors();
  const shell = createPageShell(root, {
    view: 'set-detail',
    eyebrow: 'Set prese',
    title: 'Caricamento set...',
    crumbs: [{ label: 'Home', href: '#/' }, { label: 'Anagrafica set prese', href: '#/anagrafica' }, { label: 'Dettaglio set' }],
  });
  showFlash(shell.notice, context.notice);
  const state: DetailState = {
    set: null, holds: [], disposed: false, busy: false, previewVersion: 0,
    pollTimer: undefined, pollController: undefined, pollFailures: 0, details: null,
  };
  const ui = buildDetailLayout(shell);
  let detailsDialog: HTMLDialogElement | null = null;

  /** Ricrea il modale dettagli con il colore corrente del set (un dialog per istanza del controller). */
  const resetDetails = (color: string): void => {
    state.details?.close();
    detailsDialog?.remove();
    detailsDialog = createHoldDetailsDialog();
    root.append(detailsDialog);
    state.details = new HoldDetailsModal(detailsDialog, color);
  };

  /** Aggiorna intestazione e titolo con i dati del set. */
  const renderHeader = (): void => {
    const set = state.set;
    if (!set) return;
    const title = requiredElement<HTMLElement>(shell.page, '#page-title');
    title.replaceChildren(createColorSwatch(set.color, 'large'), createElement('span', undefined, set.description));
    title.dataset.setDescription = set.description;
    const current = shell.page.querySelector<HTMLElement>('.breadcrumbs [aria-current="page"]');
    if (current) current.textContent = set.description;
    ui.meta.textContent = `${holdCountLabel(state.holds.length)} · colore ${set.color.toUpperCase()}`;
    shell.page.style.setProperty('--set-color', set.color);
    document.title = `${set.description} · The Route Setter`;
  };

  /** Ridisegna la griglia delle miniature o lo stato vuoto. */
  const renderGrid = (): void => {
    ui.grid.replaceChildren();
    if (state.holds.length === 0) {
      const empty = createElement('div', 'empty-state empty-state--card');
      empty.dataset.emptyState = '';
      empty.append(
        createElement('p', 'empty-state-title', 'Nessuna presa: carica i modelli GLB.'),
        createElement('p', undefined, 'Trascina i file nell’area di caricamento oppure usa il pulsante “Scegli file GLB”.'),
      );
      ui.grid.append(empty);
    } else {
      state.holds.forEach((hold) => ui.grid.append(holdTile(hold)));
    }
    renderHeader();
  };

  /** Crea la card di una presa con miniatura, stato collider e comandi. */
  const holdTile = (hold: HoldManifest): HTMLElement => {
    const name = holdDisplayName(hold);
    const tile = createElement('article', 'hold-tile');
    tile.dataset.holdId = hold.id;
    const thumb = createElement('button', 'hold-tile-thumb');
    thumb.type = 'button';
    thumb.dataset.details = '';
    thumb.setAttribute('aria-label', `Dettagli ${name}`);
    if (hold.previewUrl) {
      const image = createElement('img');
      // Il parametro di versione forza il ricaricamento dopo una rigenerazione delle anteprime.
      image.src = state.previewVersion > 0 ? `${hold.previewUrl}?v=${state.previewVersion}` : hold.previewUrl;
      image.alt = `Anteprima ${name}`;
      image.loading = 'lazy';
      image.decoding = 'async';
      image.dataset.holdPreview = '';
      image.addEventListener('error', () => {
        image.replaceWith(createElement('span', 'hold-tile-placeholder', 'Anteprima non disponibile'));
      }, { once: true });
      thumb.append(image);
    } else {
      thumb.append(createElement('span', 'hold-tile-placeholder', 'Anteprima non disponibile'));
    }
    const body = createElement('div', 'hold-tile-body');
    const heading = createElement('h3', undefined, name);
    heading.title = name;
    const status = createElement('span', 'collider-state', colliderStatusLabel(hold.colliderStatus));
    status.dataset.colliderState = '';
    status.dataset.state = hold.colliderStatus.toLowerCase();
    status.title = 'Stato del collider fisico';
    const failure = createElement('p', 'collider-failure', hold.colliderFailureReason ?? 'Motivo non disponibile.');
    failure.dataset.colliderFailure = '';
    failure.hidden = hold.colliderStatus !== 'Failed';
    const remove = createElement('button', 'icon-button icon-button--danger', '×');
    remove.type = 'button';
    remove.dataset.deleteHold = '';
    remove.setAttribute('aria-label', `Elimina ${name}`);
    remove.title = 'Elimina presa';
    const row = createElement('div', 'hold-tile-row');
    row.append(heading, remove);
    body.append(row, status, failure);
    tile.append(thumb, body);

    thumb.addEventListener('click', () => void openDetails(hold));
    remove.addEventListener('click', () => void runExclusive(async () => {
      const confirmed = await confirmDialog({
        title: 'Eliminare la presa?',
        message: `La presa "${name}" verrà rimossa dal set insieme al modello e all’anteprima.`,
        confirmLabel: 'Elimina presa',
        danger: true,
      });
      if (!confirmed) return;
      await deleteHold(setId, hold.id);
      state.holds = state.holds.filter((candidate) => candidate.id !== hold.id);
      renderGrid();
      showNotice(shell.notice, `Presa "${name}" eliminata.`, 'success');
    }, 'Impossibile eliminare la presa.'));
    return tile;
  };

  /** Apre il modale 3D della presa con il colore del set. */
  const openDetails = async (hold: HoldManifest): Promise<void> => {
    if (!state.details) return;
    try {
      await state.details.open(hold);
    } catch (error) {
      showNotice(shell.notice, errors.message(error, 'HoldDetails', 'Impossibile mostrare i dettagli.'), 'error');
    }
  };

  /** Aggiorna in place lo stato collider delle prese, senza ricaricare le miniature. */
  const applyReadiness = (states: readonly HoldReadiness[]): void => {
    let changed = false;
    state.holds = state.holds.map((hold) => {
      const next = states.find((candidate) => candidate.id === hold.id);
      if (!next || (next.colliderStatus === hold.colliderStatus && next.colliderUrl === hold.colliderUrl)) return hold;
      changed = true;
      return { ...hold, colliderStatus: next.colliderStatus, colliderUrl: next.colliderUrl, colliderFailureReason: next.colliderFailureReason ?? null };
    });
    if (!changed) return;
    for (const hold of state.holds) {
      const tile = ui.grid.querySelector<HTMLElement>(`[data-hold-id="${CSS.escape(hold.id)}"]`);
      if (!tile) continue;
      const status = requiredElement<HTMLElement>(tile, '[data-collider-state]');
      status.dataset.state = hold.colliderStatus.toLowerCase();
      status.textContent = colliderStatusLabel(hold.colliderStatus);
      const failure = requiredElement<HTMLElement>(tile, '[data-collider-failure]');
      failure.hidden = hold.colliderStatus !== 'Failed';
      failure.textContent = hold.colliderFailureReason ?? 'Motivo non disponibile.';
    }
  };

  /** Pianifica il polling degli stati finché esistono prese in attesa, con backoff sugli errori. */
  const schedulePolling = (): void => {
    if (state.disposed || state.pollTimer !== undefined || state.pollController || !state.holds.some(isWaiting)) return;
    const delay = Math.min(POLL_MAX_INTERVAL_MS, POLL_INTERVAL_MS * 2 ** state.pollFailures);
    state.pollTimer = setTimeout(() => {
      state.pollTimer = undefined;
      void poll();
    }, delay);
  };

  /** Esegue una lettura degli stati collider con timeout. */
  const poll = async (): Promise<void> => {
    const controller = new AbortController();
    state.pollController = controller;
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const states = await fetchHoldReadiness(holdSetEndpoints(setId), controller.signal);
      if (state.disposed) return;
      state.pollFailures = 0;
      applyReadiness(states);
    } catch (error) {
      if (state.disposed) return;
      state.pollFailures = Math.min(state.pollFailures + 1, 4);
      ui.pollStatus.textContent = errors.message(error, 'HoldSetReadiness', 'Impossibile aggiornare lo stato dei collider.');
    } finally {
      clearTimeout(timeout);
      state.pollController = undefined;
      if (!state.disposed) {
        if (state.pollFailures === 0) ui.pollStatus.textContent = '';
        updatePollIndicator();
        schedulePolling();
      }
    }
  };

  /** Mostra se sono presenti collider ancora in elaborazione. */
  const updatePollIndicator = (): void => {
    const waiting = state.holds.filter(isWaiting).length;
    ui.pollIndicator.hidden = waiting === 0;
    ui.pollIndicator.textContent = waiting === 0 ? '' : `Collider in elaborazione: ${waiting}`;
  };

  /** Carica in sequenza i GLB scelti, generando le miniature con un solo renderer WebGL. */
  const uploadFiles = (files: readonly File[]): Promise<void> => runExclusive(async () => {
    const set = state.set;
    if (!set || files.length === 0) return;
    const report: Array<{ name: string; ok: boolean; text: string }> = [];
    const renderer = new HoldThumbnailRenderer();
    ui.progress.hidden = false;
    ui.progressBar.max = files.length;
    ui.report.replaceChildren();
    ui.report.hidden = true;
    try {
      for (const [index, file] of files.entries()) {
        if (state.disposed) return;
        const name = holdNameFromFile(file.name);
        ui.progressBar.value = index;
        ui.progressText.textContent = `Caricamento ${index + 1}/${files.length}: ${name}`;
        const check = await checkGlbFile(file);
        if (!check.ok) {
          report.push({ name: file.name, ok: false, text: `scartato, ${check.reason}` });
          continue;
        }
        let preview: Blob | null = null;
        let previewNote = '';
        try {
          preview = await renderer.render(await file.arrayBuffer(), set.color);
        } catch {
          previewNote = ' (anteprima non generata)';
        }
        try {
          const created = await uploadHold(setId, file, file.name, preview);
          state.holds = [...state.holds.filter((hold) => hold.id !== created.id), created];
          renderGrid();
          report.push({ name: file.name, ok: true, text: `caricato${previewNote}` });
        } catch (error) {
          report.push({ name: file.name, ok: false, text: errors.message(error, 'HoldUpload', 'Impossibile caricare il modello della presa.') });
        }
      }
    } finally {
      renderer.dispose();
      ui.progressBar.value = files.length;
    }
    if (state.disposed) return;
    const succeeded = report.filter((entry) => entry.ok).length;
    ui.progressText.textContent = `Caricamento completato: ${succeeded} di ${files.length} file caricati.`;
    report.forEach((entry) => {
      const item = createElement('li', entry.ok ? 'upload-ok' : 'upload-error');
      item.dataset.uploadResult = entry.ok ? 'ok' : 'error';
      item.append(createElement('strong', undefined, entry.name), document.createTextNode(` — ${entry.text}`));
      ui.report.append(item);
    });
    ui.report.hidden = report.length === 0;
    showNotice(
      shell.notice,
      `Caricate ${succeeded} prese su ${files.length}.${succeeded < files.length ? ' Controlla il riepilogo per i file non caricati.' : ''}`,
      succeeded === files.length ? 'success' : 'error',
    );
    updatePollIndicator();
    schedulePolling();
  }, 'Impossibile completare il caricamento.');

  /** Esegue un'operazione alla volta, disabilitando i comandi della pagina. */
  const runExclusive = async (operation: () => Promise<void>, fallback: string): Promise<void> => {
    if (state.busy || state.disposed) return;
    state.busy = true;
    shell.page.dataset.busy = 'true';
    setControlsDisabled(true);
    try {
      await operation();
    } catch (error) {
      if (!state.disposed) showNotice(shell.notice, errors.message(error, 'HoldSetDetail', fallback), 'error');
    } finally {
      state.busy = false;
      delete shell.page.dataset.busy;
      if (!state.disposed) setControlsDisabled(false);
    }
  };

  /** Abilita o disabilita i comandi che modificano il set. */
  const setControlsDisabled = (disabled: boolean): void => {
    ui.input.disabled = disabled;
    ui.dropzone.dataset.disabled = String(disabled);
    shell.page.querySelectorAll<HTMLButtonElement>('button[data-edit-set], button[data-delete-set], button[data-delete-hold]')
      .forEach((button) => { button.disabled = disabled; });
  };

  ui.input.addEventListener('change', () => {
    const files = Array.from(ui.input.files ?? []);
    ui.input.value = '';
    void uploadFiles(files);
  });
  ui.dropzone.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = state.busy ? 'none' : 'copy';
    ui.dropzone.dataset.dragging = 'true';
  });
  ui.dropzone.addEventListener('dragleave', () => { delete ui.dropzone.dataset.dragging; });
  ui.dropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    delete ui.dropzone.dataset.dragging;
    if (state.busy) {
      showNotice(shell.notice, 'Attendi il termine dell’operazione in corso prima di caricare altri file.', 'error');
      return;
    }
    void uploadFiles(Array.from(event.dataTransfer?.files ?? []));
  });

  ui.edit.addEventListener('click', () => void runExclusive(async () => {
    const set = state.set;
    if (!set) return;
    const outcome = await editSetFlow({ ...set, holdCount: state.holds.length }, (message) => showNotice(shell.notice, message));
    if (!outcome) return;
    state.set = outcome.set;
    resetDetails(outcome.set.color);
    if (outcome.regeneration) {
      state.previewVersion += 1;
      state.holds = [...await fetchSetHolds(setId)];
    }
    renderGrid();
    showNotice(shell.notice, outcome.message, outcome.regeneration?.failed.length ? 'error' : 'success');
  }, 'Impossibile aggiornare il set di prese.'));
  ui.remove.addEventListener('click', () => void runExclusive(async () => {
    const set = state.set;
    if (!set || !await deleteSetFlow({ ...set, holdCount: state.holds.length })) return;
    setFlashNotice(`Set "${set.description}" eliminato.`, 'success');
    context.navigate({ kind: 'registry' }, true);
  }, 'Impossibile eliminare il set di prese.'));

  /** Carica set e prese; un set inesistente riporta all'elenco con un avviso. */
  const load = async (): Promise<void> => {
    setControlsDisabled(true);
    try {
      const [set, holds] = await Promise.all([fetchHoldSet(setId), fetchSetHolds(setId)]);
      if (state.disposed) return;
      state.set = set;
      state.holds = [...holds];
      resetDetails(set.color);
      ui.workArea.hidden = false;
      renderGrid();
      setControlsDisabled(false);
      updatePollIndicator();
      schedulePolling();
    } catch (error) {
      if (state.disposed) return;
      if (isNotFoundError(error)) {
        setFlashNotice('Il set richiesto non esiste: scegli un set dall’elenco.', 'error');
        context.navigate({ kind: 'registry' }, true);
        return;
      }
      requiredElement<HTMLElement>(shell.page, '#page-title').textContent = 'Set non disponibile';
      showNotice(shell.notice, errors.message(error, 'HoldSetDetail', 'Impossibile caricare il set di prese.'), 'error');
    }
  };
  void load();

  /** Un file rilasciato fuori dall'area di caricamento non deve far navigare il browser verso il file. */
  const blockStrayDrop = (event: DragEvent): void => {
    if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
  };
  window.addEventListener('dragover', blockStrayDrop);
  window.addEventListener('drop', blockStrayDrop);

  return () => {
    window.removeEventListener('dragover', blockStrayDrop);
    window.removeEventListener('drop', blockStrayDrop);
    state.disposed = true;
    clearTimeout(state.pollTimer);
    state.pollController?.abort();
    state.details?.close();
    detailsDialog?.remove();
    errors.dispose();
  };
}

/** Stato mutabile della vista di dettaglio. */
interface DetailState {
  set: HoldSet | null;
  holds: HoldManifest[];
  disposed: boolean;
  busy: boolean;
  previewVersion: number;
  pollTimer: ReturnType<typeof setTimeout> | undefined;
  pollController: AbortController | undefined;
  pollFailures: number;
  details: HoldDetailsModal | null;
}

/** Riferimenti agli elementi della vista di dettaglio. */
interface DetailLayout {
  readonly workArea: HTMLElement;
  readonly meta: HTMLElement;
  readonly edit: HTMLButtonElement;
  readonly remove: HTMLButtonElement;
  readonly dropzone: HTMLElement;
  readonly input: HTMLInputElement;
  readonly progress: HTMLElement;
  readonly progressBar: HTMLProgressElement;
  readonly progressText: HTMLElement;
  readonly report: HTMLUListElement;
  readonly grid: HTMLElement;
  readonly pollIndicator: HTMLElement;
  readonly pollStatus: HTMLElement;
}

/** Costruisce la struttura statica della vista: comandi, area di caricamento e griglia. */
function buildDetailLayout(shell: PageShell): DetailLayout {
  const meta = createElement('p', 'page-lead');
  meta.dataset.setMeta = '';
  shell.titleRow.firstElementChild?.append(meta);

  const edit = createElement('button', 'secondary', 'Modifica set');
  edit.type = 'button';
  edit.dataset.editSet = '';
  const remove = createElement('button', 'danger', 'Elimina set');
  remove.type = 'button';
  remove.dataset.deleteSet = '';
  shell.actions.append(edit, remove);

  const workArea = createElement('div', 'set-detail');
  workArea.hidden = true;

  const dropzone = createElement('section', 'dropzone');
  dropzone.dataset.uploadDropzone = '';
  dropzone.setAttribute('aria-labelledby', 'upload-title');
  const uploadText = createElement('div', 'dropzone-text');
  const uploadTitle = createElement('h2', undefined, 'Carica modelli GLB');
  uploadTitle.id = 'upload-title';
  uploadText.append(
    uploadTitle,
    createElement('p', undefined, 'Trascina qui uno o più file .glb (massimo 50 MB ciascuno) oppure sceglili dal computer. La miniatura viene generata automaticamente con il colore del set.'),
  );
  const picker = createElement('label', 'button-primary file-picker');
  const input = createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = '.glb,model/gltf-binary';
  input.dataset.uploadInput = '';
  picker.append(createElement('span', undefined, 'Scegli file GLB'), input);
  const progress = createElement('div', 'upload-progress');
  progress.hidden = true;
  progress.dataset.uploadProgress = '';
  const progressText = createElement('p', 'upload-progress-text');
  progressText.setAttribute('role', 'status');
  progressText.dataset.uploadProgressText = '';
  const progressBar = createElement('progress');
  progressBar.max = 1;
  progressBar.value = 0;
  progressBar.setAttribute('aria-label', 'Avanzamento caricamento');
  const report = createElement('ul', 'upload-report');
  report.dataset.uploadReport = '';
  report.hidden = true;
  progress.append(progressText, progressBar, report);
  dropzone.append(uploadText, picker, progress);

  const gridHeader = createElement('div', 'section-heading');
  gridHeader.append(createElement('h2', undefined, 'Prese del set'));
  const pollIndicator = createElement('span', 'poll-indicator');
  pollIndicator.dataset.pollIndicator = '';
  pollIndicator.hidden = true;
  const pollStatus = createElement('span', 'poll-error');
  pollStatus.setAttribute('aria-live', 'polite');
  gridHeader.append(pollIndicator, pollStatus);
  const grid = createElement('div', 'hold-grid');
  grid.dataset.holdGrid = '';

  workArea.append(dropzone, gridHeader, grid);
  shell.content.append(workArea);
  return {
    workArea, meta, edit, remove, dropzone, input, progress, progressBar, progressText, report, grid, pollIndicator, pollStatus,
  };
}
