import { confirmDialog } from '../app/setDialogs';
import { createColorSwatch, createElement, holdCountLabel, requiredElement } from '../app/dom';
import { setFlashNotice } from '../app/router';
import type { ViewContext } from '../app/view';
import { ViewErrors } from '../app/viewErrors';
import {
  colliderStatusLabel, fetchHoldReadiness, holdDisplayName, holdSetEndpoints, type HoldManifest, type HoldReadiness,
} from '../api/holdApi';
import {
  deleteHold, fetchHoldOptions, fetchHoldSet, fetchSetHolds, isNotFoundError, optionLabel, type HoldOptions, type HoldSet,
} from '../api/holdSetApi';
import { availabilityLabel, fetchHoldUsage, placedHolds, type HoldUsage } from '../api/holdUsageApi';
import { createHoldDetailsDialog, HoldDetailsModal } from '../catalog/holdDetailsModal';
import { versionedPreviewUrl } from '../holds/previewVersions';
import { availabilityBadge } from './holdCarousel';
import { addHoldDialog, editHoldDialog } from './holdDialogs';
import { createPageShell, showFlash, showNotice, type PageShell } from './pageShell';
import { deleteSetFlow, editSetFlow } from './setActions';

/** Intervallo base del polling degli stati collider, in millisecondi. */
const POLL_INTERVAL_MS = 2000;
const POLL_MAX_INTERVAL_MS = 30_000;

/** Stato collider ancora in elaborazione sul backend. */
function isWaiting(hold: Pick<HoldManifest, 'colliderStatus'>): boolean {
  return hold.colliderStatus === 'Pending' || hold.colliderStatus === 'Missing';
}

/** Monta il dettaglio di un set: prese con dati anagrafici, aggiunta e modifica, modale 3D e stato collider. */
export function mountSetDetailView(root: HTMLElement, setId: string, context: ViewContext): () => void {
  const errors = new ViewErrors();
  const shell = createPageShell(root, {
    view: 'set-detail',
    eyebrow: 'Set prese',
    title: 'Caricamento set...',
    crumbs: [{ label: 'Home', href: '#/' }, { label: 'Magazzino prese', href: '#/anagrafica' }, { label: 'Dettaglio set' }],
  });
  showFlash(shell.notice, context.notice);
  const state: DetailState = {
    set: null, holds: [], used: null, options: null, disposed: false, busy: false,
    pollTimer: undefined, pollController: undefined, pollFailures: 0,
  };
  const ui = buildDetailLayout(shell);
  const detailsDialog = createHoldDetailsDialog();
  root.append(detailsDialog);
  const details = new HoldDetailsModal(detailsDialog);

  /** Aggiorna intestazione e titolo con i dati del set. */
  const renderHeader = (): void => {
    const set = state.set;
    if (!set) return;
    const title = requiredElement<HTMLElement>(shell.page, '#page-title');
    title.replaceChildren(createColorSwatch(set.color, 'large'), createElement('span', undefined, set.name));
    title.dataset.setName = set.name;
    ui.description.textContent = set.description;
    ui.description.hidden = set.description.length === 0;
    const current = shell.page.querySelector<HTMLElement>('.breadcrumbs [aria-current="page"]');
    if (current) current.textContent = set.name;
    ui.meta.replaceChildren(
      createElement('span', 'meta-pill meta-pill--availability',
        state.used ? availabilityLabel(state.holds.length, state.used.size) : holdCountLabel(state.holds.length)),
      createElement('span', 'meta-pill meta-pill--mono', `Colore ${set.color.toUpperCase()}`),
    );
    shell.page.style.setProperty('--set-color', set.color);
    document.title = `${set.name} · The Route Setter`;
  };

  /** Ridisegna la griglia delle miniature o lo stato vuoto. */
  const renderGrid = (): void => {
    ui.grid.replaceChildren();
    if (state.holds.length === 0) {
      const empty = createElement('div', 'empty-state empty-state--card');
      empty.dataset.emptyState = '';
      empty.append(
        createElement('p', 'empty-state-title', 'Nessuna presa: usa «Aggiungi presa»'),
        createElement('p', undefined, 'Carica i modelli GLB uno alla volta indicando tipologia e ancoraggio di ciascuna presa.'),
      );
      ui.grid.append(empty);
    } else {
      state.holds.forEach((hold) => ui.grid.append(holdTile(hold)));
    }
    renderHeader();
  };

  /** Crea la card di una presa con miniatura, dati anagrafici, stato collider e comandi. */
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
      image.src = versionedPreviewUrl(hold.previewUrl);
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
    const edit = createElement('button', 'icon-button', '✎');
    edit.type = 'button';
    edit.dataset.editHold = '';
    edit.setAttribute('aria-label', `Modifica ${name}`);
    edit.title = 'Modifica presa';
    const remove = createElement('button', 'icon-button icon-button--danger', '×');
    remove.type = 'button';
    remove.dataset.deleteHold = '';
    remove.setAttribute('aria-label', `Elimina ${name}`);
    remove.title = 'Elimina presa';
    const tools = createElement('div', 'hold-tile-tools');
    tools.append(edit, remove);
    const row = createElement('div', 'hold-tile-row');
    row.append(heading);

    const tags = createElement('p', 'hold-tile-tags');
    const type = createElement('span', 'tag', optionLabel(state.options?.holdTypes, hold.type));
    type.dataset.holdType = hold.type ?? '';
    type.title = 'Tipologia';
    const anchoring = createElement('span', 'tag tag--muted', optionLabel(state.options?.anchorings, hold.anchoring));
    anchoring.dataset.holdAnchoring = hold.anchoring ?? '';
    anchoring.title = 'Ancoraggio';
    tags.append(type, anchoring);

    const status = createElement('span', 'collider-state', colliderStatusLabel(hold.colliderStatus));
    status.dataset.colliderState = '';
    status.dataset.state = hold.colliderStatus.toLowerCase();
    status.title = 'Stato del collider fisico';
    const failure = createElement('p', 'collider-failure', hold.colliderFailureReason ?? 'Motivo non disponibile.');
    failure.dataset.colliderFailure = '';
    failure.hidden = hold.colliderStatus !== 'Failed';
    body.append(row, tags);
    if (state.used) {
      tile.dataset.holdUsed = String(state.used.has(hold.id));
      body.append(availabilityBadge(state.used.get(hold.id)));
    }
    body.append(status, failure);
    tile.append(thumb, tools, body);

    thumb.addEventListener('click', () => void openDetails(hold));
    edit.addEventListener('click', () => void runExclusive(async () => {
      const updated = await editHoldDialog({ setId, hold });
      if (!updated || state.disposed) return;
      state.holds = state.holds.map((candidate) => (candidate.id === updated.id ? updated : candidate));
      renderGrid();
      showNotice(shell.notice, `Presa "${holdDisplayName(updated)}" aggiornata.`, 'success');
    }, 'Impossibile aggiornare la presa.'));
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

  /** Apre il modale 3D della presa con i dati del set. */
  const openDetails = async (hold: HoldManifest): Promise<void> => {
    try {
      await details.open(hold, {
        setName: state.set?.name, setColor: state.set?.color, ...(state.used ? { usage: state.used.get(hold.id) ?? null } : {}),
      });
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
    shell.page.querySelectorAll<HTMLButtonElement>(
      'button[data-add-hold], button[data-edit-set], button[data-delete-set], button[data-delete-hold], button[data-edit-hold]',
    ).forEach((button) => { button.disabled = disabled; });
  };

  ui.add.addEventListener('click', () => void runExclusive(async () => {
    const set = state.set;
    if (!set) return;
    const added = await addHoldDialog({
      set,
      onAdded: (created) => {
        if (state.disposed) return;
        state.holds = [...state.holds.filter((hold) => hold.id !== created.id), created];
        renderGrid();
        updatePollIndicator();
        schedulePolling();
      },
    });
    if (added > 0 && !state.disposed) {
      showNotice(shell.notice, added === 1 ? 'Presa aggiunta al set.' : `${added} prese aggiunte al set.`, 'success');
    }
  }, 'Impossibile aggiungere la presa.'));
  ui.edit.addEventListener('click', () => void runExclusive(async () => {
    const set = state.set;
    if (!set) return;
    const saved = await editSetFlow({ ...set, holdCount: state.holds.length });
    if (!saved) return;
    state.set = saved;
    renderHeader();
    showNotice(shell.notice, 'Set aggiornato.', 'success');
  }, 'Impossibile aggiornare il set di prese.'));
  ui.remove.addEventListener('click', () => void runExclusive(async () => {
    const set = state.set;
    if (!set || !await deleteSetFlow({ ...set, holdCount: state.holds.length })) return;
    setFlashNotice(`Set "${set.name}" eliminato.`, 'success');
    context.navigate({ view: 'registry' }, { replace: true });
  }, 'Impossibile eliminare il set di prese.'));

  /** Carica set, prese ed elenchi anagrafici; un set inesistente riporta all'elenco con un avviso. */
  const load = async (): Promise<void> => {
    setControlsDisabled(true);
    try {
      const [set, holds, usages] = await Promise.all([
        fetchHoldSet(setId),
        fetchSetHolds(setId),
        // Senza disponibilita il set resta gestibile.
        fetchHoldUsage(setId).catch((error: unknown) => {
          if (!state.disposed) showNotice(shell.notice, errors.message(error, 'HoldSetDetail', 'Impossibile verificare le prese gia usate.'), 'error');
          return null;
        }),
      ]);
      if (state.disposed) return;
      state.set = set;
      state.holds = [...holds];
      state.used = usages ? placedHolds(usages, setId) : null;
      ui.workArea.hidden = false;
      renderGrid();
      setControlsDisabled(false);
      updatePollIndicator();
      schedulePolling();
      // Le etichette arrivano dopo: fino ad allora tipologia e ancoraggio restano "Non specificato".
      void fetchHoldOptions().then((options) => {
        if (state.disposed) return;
        state.options = options;
        renderGrid();
      }, () => { /* Le card restano utilizzabili anche senza etichette. */ });
    } catch (error) {
      if (state.disposed) return;
      if (isNotFoundError(error)) {
        setFlashNotice('Il set richiesto non esiste: scegli un set dall’elenco.', 'error');
        context.navigate({ view: 'registry' }, { replace: true });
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
    details.close();
    detailsDialog.remove();
    errors.dispose();
  };
}

/** Stato mutabile della vista di dettaglio. */
interface DetailState {
  set: HoldSet | null;
  holds: HoldManifest[];
  /** Prese usate da vie completate o montate; null se la disponibilita non e nota. */
  used: ReadonlyMap<string, HoldUsage> | null;
  options: HoldOptions | null;
  disposed: boolean;
  busy: boolean;
  pollTimer: ReturnType<typeof setTimeout> | undefined;
  pollController: AbortController | undefined;
  pollFailures: number;
}

/** Riferimenti agli elementi della vista di dettaglio. */
interface DetailLayout {
  readonly workArea: HTMLElement;
  readonly description: HTMLElement;
  readonly meta: HTMLElement;
  readonly add: HTMLButtonElement;
  readonly edit: HTMLButtonElement;
  readonly remove: HTMLButtonElement;
  readonly grid: HTMLElement;
  readonly pollIndicator: HTMLElement;
  readonly pollStatus: HTMLElement;
}

/** Costruisce la struttura statica della vista: comandi del set e griglia delle prese. */
function buildDetailLayout(shell: PageShell): DetailLayout {
  const description = createElement('p', 'page-lead set-detail-description');
  description.dataset.setDescriptionText = '';
  description.hidden = true;
  const meta = createElement('p', 'set-detail-meta');
  meta.dataset.setMeta = '';
  shell.titleRow.firstElementChild?.append(description, meta);

  const add = createElement('button', 'button-success', 'Aggiungi presa');
  add.type = 'button';
  add.dataset.addHold = '';
  const edit = createElement('button', 'secondary', 'Modifica set');
  edit.type = 'button';
  edit.dataset.editSet = '';
  const remove = createElement('button', 'danger', 'Elimina set');
  remove.type = 'button';
  remove.dataset.deleteSet = '';
  shell.actions.append(add, edit, remove);

  const workArea = createElement('div', 'set-detail');
  workArea.hidden = true;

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

  workArea.append(gridHeader, grid);
  shell.content.append(workArea);
  return { workArea, description, meta, add, edit, remove, grid, pollIndicator, pollStatus };
}
