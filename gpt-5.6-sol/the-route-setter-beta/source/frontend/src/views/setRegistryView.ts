import { createElement, formatSetDate, holdCountLabel } from '../app/dom';
import type { ViewContext } from '../app/view';
import { availabilityLabel, fetchHoldUsage, placedHolds, type HoldUsage } from '../api/holdUsageApi';
import { ViewErrors } from '../app/viewErrors';
import type { HoldManifest } from '../api/holdApi';
import { fetchHoldOptions, fetchHoldSets, fetchSetHolds, type HoldOptions, type HoldSet } from '../api/holdSetApi';
import { createHoldDetailsDialog, HoldDetailsModal } from '../catalog/holdDetailsModal';
import {
  COLOR_FILTER_DEFAULT_TOLERANCE, COLOR_FILTER_MAX_TOLERANCE, COLOR_FILTER_MIN_TOLERANCE,
} from '../holds/colorSimilarity';
import { HoldCarousel } from './holdCarousel';
import { createPageShell, showFlash, showNotice } from './pageShell';
import { createSetFlow, deleteSetFlow, editSetFlow } from './setActions';
import {
  clampTolerance, EMPTY_SET_FILTER, filterHoldSets, hasActiveFilters, loadStoredFilters, resultCountLabel,
  storeFilters, toleranceLabel, type SetFilterCriteria,
} from './setFilters';

/** Sezione di un set nell'elenco, con il proprio carosello. */
interface SetSection {
  readonly set: HoldSet;
  readonly element: HTMLElement;
  readonly carousel: HoldCarousel;
}

/** Colore proposto dal selettore quando il filtro colore e inattivo. */
const FILTER_PLACEHOLDER_COLOR = '#2D6FD6';

/**
 * Monta l'anagrafica: filtri testuale e colore, poi ogni set a tutta larghezza con il carosello
 * delle sue prese (caricate in modo pigro quando la sezione entra nella pagina).
 */
export function mountSetRegistryView(root: HTMLElement, context: ViewContext): () => void {
  const errors = new ViewErrors();
  let disposed = false;
  let busy = false;
  let sets: readonly HoldSet[] = [];
  /** Uso delle prese di tutti i set; null se non e stato possibile leggerlo. */
  let usages: readonly HoldUsage[] | null = null;
  let sections = new Map<string, SetSection>();
  let criteria: SetFilterCriteria = loadStoredFilters();
  let holdOptions: HoldOptions | null = null;
  const holdsCache = new Map<string, Promise<readonly HoldManifest[]>>();
  const shell = createPageShell(root, {
    view: 'registry',
    eyebrow: 'Magazzino prese',
    title: 'Set prese',
    crumbs: [{ label: 'Home', href: '#/' }, { label: 'Magazzino prese' }],
    lead: 'Ogni set raccoglie prese affini sotto un nome, una descrizione e un colore indicativo.',
  });
  showFlash(shell.notice, context.notice);

  const create = createElement('button', 'button-primary', 'Nuovo set');
  create.type = 'button';
  create.dataset.createSet = '';
  shell.actions.append(create);

  const filters = buildFilterBar();
  const list = createElement('div', 'set-showcase-list');
  list.dataset.setList = '';
  list.setAttribute('aria-busy', 'true');
  list.append(createElement('p', 'empty-state', 'Caricamento set...'));
  shell.content.append(filters.element, list);

  const detailsDialog = createHoldDetailsDialog();
  root.append(detailsDialog);
  const details = new HoldDetailsModal(detailsDialog);

  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer?.unobserve(entry.target);
      const section = [...sections.values()].find((candidate) => candidate.element === entry.target);
      if (section) void loadCarousel(section);
    }
  }, { rootMargin: '320px 0px' });

  /** Blocca i comandi durante un'operazione per evitare richieste concorrenti. */
  const setBusy = (value: boolean): void => {
    busy = value;
    shell.page.querySelectorAll<HTMLButtonElement>('button[data-create-set], button[data-edit-set], button[data-delete-set]')
      .forEach((button) => { button.disabled = value; });
  };

  /** Prese usate di un set, null se la disponibilita non e nota. */
  const usedHolds = (setId: string): Map<string, HoldUsage> | null => (usages ? placedHolds(usages, setId) : null);

  /** Carica (una volta per set) le prese del carosello. */
  const loadCarousel = async (section: SetSection): Promise<void> => {
    const { set, carousel } = section;
    if (set.holdCount === 0) {
      carousel.showEmpty();
      return;
    }
    carousel.showLoading(set.holdCount);
    let request = holdsCache.get(set.id);
    if (!request) {
      request = fetchSetHolds(set.id);
      holdsCache.set(set.id, request);
      request.catch(() => holdsCache.delete(set.id));
    }
    try {
      const holds = await request;
      if (disposed || sections.get(set.id) !== section) return;
      carousel.showHolds(holds, holdOptions, usedHolds(set.id));
    } catch (error) {
      if (disposed || sections.get(set.id) !== section) return;
      carousel.showError(errors.message(error, 'HoldSetRegistry', 'Prese non disponibili.'));
    }
  };

  /** Crea la sezione di un set: intestazione con azioni e carosello delle prese. */
  const setSection = (set: HoldSet): SetSection => {
    const element = createElement('article', 'set-showcase');
    element.dataset.setId = set.id;
    element.style.setProperty('--set-color', set.color);
    element.setAttribute('aria-labelledby', `set-title-${set.id}`);

    const head = createElement('header', 'set-showcase-head');
    const swatch = createElement('span', 'set-showcase-swatch');
    swatch.dataset.swatchColor = set.color;
    swatch.setAttribute('aria-hidden', 'true');
    const ident = createElement('div', 'set-showcase-ident');
    const title = createElement('h2', 'set-showcase-title');
    title.id = `set-title-${set.id}`;
    const link = createElement('a', undefined, set.name);
    link.href = `#/anagrafica/${set.id}`;
    link.dataset.openSet = '';
    title.append(link);
    ident.append(title);
    if (set.description) {
      const description = createElement('p', 'set-showcase-description', set.description);
      description.dataset.setDescriptionText = '';
      ident.append(description);
    }
    const meta = createElement('p', 'set-showcase-meta');
    const used = usedHolds(set.id);
    const count = createElement('span', 'meta-pill meta-pill--availability',
      used ? availabilityLabel(set.holdCount, used.size) : holdCountLabel(set.holdCount));
    count.dataset.setHoldCount = String(set.holdCount);
    if (used) count.dataset.setAvailableCount = String(Math.max(0, set.holdCount - used.size));
    const color = createElement('span', 'meta-pill meta-pill--mono', set.color.toUpperCase());
    color.dataset.setColorValue = '';
    meta.append(count, color);
    const created = formatSetDate(set.createdAt);
    if (created) meta.append(createElement('span', 'set-showcase-date', `Creato il ${created}`));
    ident.append(meta);

    const actions = createElement('div', 'set-showcase-actions');
    const open = createElement('a', 'button-link', 'Apri');
    open.href = `#/anagrafica/${set.id}`;
    open.setAttribute('aria-label', `Apri il set ${set.name}`);
    const edit = createElement('button', 'secondary', 'Modifica');
    edit.type = 'button';
    edit.dataset.editSet = '';
    edit.setAttribute('aria-label', `Modifica il set ${set.name}`);
    const remove = createElement('button', 'danger ghost', 'Elimina');
    remove.type = 'button';
    remove.dataset.deleteSet = '';
    remove.setAttribute('aria-label', `Elimina il set ${set.name}`);
    actions.append(open, edit, remove);
    head.append(swatch, ident, actions);

    const section: SetSection = {
      set,
      element,
      carousel: new HoldCarousel(set, {
        openHold: (hold) => void openDetails(set, hold),
        retry: () => void loadCarousel(section),
      }),
    };
    element.append(head, section.carousel.element);
    section.carousel.showLoading(Math.min(set.holdCount, 6));

    edit.addEventListener('click', () => void runExclusive(async () => {
      const saved = await editSetFlow(set);
      if (!saved) return;
      showNotice(shell.notice, `Set "${saved.name}" aggiornato.`, 'success');
      await reload();
    }, 'Impossibile aggiornare il set di prese.'));
    remove.addEventListener('click', () => void runExclusive(async () => {
      if (!await deleteSetFlow(set)) return;
      holdsCache.delete(set.id);
      showNotice(shell.notice, `Set "${set.name}" eliminato.`, 'success');
      await reload();
    }, 'Impossibile eliminare il set di prese.'));
    return section;
  };

  /** Apre il modale 3D di una presa del carosello. */
  const openDetails = async (set: HoldSet, hold: HoldManifest): Promise<void> => {
    try {
      const used = usedHolds(set.id);
      await details.open(hold, { setName: set.name, setColor: set.color, ...(used ? { usage: used.get(hold.id) ?? null } : {}) });
    } catch (error) {
      showNotice(shell.notice, errors.message(error, 'HoldDetails', 'Impossibile mostrare i dettagli.'), 'error');
    }
  };

  /** Ricostruisce le sezioni dopo un nuovo elenco dal backend. */
  const rebuild = (): void => {
    sections.forEach((section) => { observer?.unobserve(section.element); section.carousel.dispose(); });
    sections = new Map(sets.map((set) => [set.id, setSection(set)]));
    filters.renderPresets(sets);
    applyFilters();
    sections.forEach((section) => {
      if (observer) observer.observe(section.element);
      else void loadCarousel(section);
    });
  };

  /** Mostra le sole sezioni che rispettano i filtri, nell'ordine dei risultati. */
  const applyFilters = (): void => {
    storeFilters(criteria);
    filters.sync(criteria);
    if (sets.length === 0) {
      const empty = createElement('div', 'empty-state empty-state--card');
      empty.dataset.emptyState = '';
      empty.append(
        createElement('p', 'empty-state-title', 'Nessun set: creane uno.'),
        createElement('p', undefined, 'Un set raccoglie prese affini da usare insieme in tracciatura.'),
      );
      list.replaceChildren(empty);
      filters.count.textContent = '';
      return;
    }
    const visible = filterHoldSets(sets, criteria);
    filters.count.textContent = resultCountLabel(visible.length, sets.length);
    if (visible.length === 0) {
      const empty = createElement('div', 'empty-state empty-state--card empty-state--filters');
      empty.dataset.filterEmpty = '';
      const clear = createElement('button', 'secondary', 'Azzera filtri');
      clear.type = 'button';
      clear.dataset.clearFilters = '';
      clear.addEventListener('click', () => {
        criteria = { ...EMPTY_SET_FILTER };
        applyFilters();
      });
      empty.append(
        createElement('p', 'empty-state-title', 'Nessun set corrisponde ai filtri'),
        createElement('p', undefined, 'Prova a cambiare il testo cercato o ad ampliare la tolleranza del colore.'),
        clear,
      );
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(...visible.map((set) => sections.get(set.id)!.element));
  };

  /** Ricarica l'elenco dal backend e lo ridisegna. */
  const reload = async (): Promise<void> => {
    try {
      let usageError: string | null = null;
      const [loaded, loadedUsages] = await Promise.all([
        fetchHoldSets(),
        // Senza disponibilita i set restano consultabili.
        fetchHoldUsage().catch((error: unknown) => {
          usageError = errors.message(error, 'HoldSetRegistry', 'Impossibile verificare le prese gia usate.');
          return null;
        }),
      ]);
      if (disposed) return;
      sets = loaded;
      usages = loadedUsages;
      rebuild();
      if (usageError) showNotice(shell.notice, usageError, 'error');
    } catch (error) {
      if (disposed) return;
      list.replaceChildren(createElement('p', 'empty-state', 'Elenco non disponibile: riprova più tardi.'));
      showNotice(shell.notice, errors.message(error, 'HoldSetRegistry', 'Impossibile caricare i set di prese.'), 'error');
    } finally {
      list.setAttribute('aria-busy', 'false');
    }
  };

  /** Esegue un'operazione alla volta mostrando un messaggio sicuro in caso di errore. */
  const runExclusive = async (operation: () => Promise<void>, fallback: string): Promise<void> => {
    if (busy || disposed) return;
    setBusy(true);
    try {
      await operation();
    } catch (error) {
      if (!disposed) showNotice(shell.notice, errors.message(error, 'HoldSetRegistry', fallback), 'error');
    } finally {
      if (!disposed) setBusy(false);
    }
  };

  filters.onChange((next) => {
    criteria = next;
    applyFilters();
  });
  create.addEventListener('click', () => void runExclusive(async () => {
    const created = await createSetFlow();
    if (!created) return;
    context.navigate({ view: 'set-detail', setId: created.id });
  }, 'Impossibile creare il set di prese.'));

  // Le etichette delle tipologie non bloccano l'elenco: arrivano e aggiornano i caroselli gia caricati.
  void fetchHoldOptions().then((options) => {
    if (disposed) return;
    holdOptions = options;
    sections.forEach((section) => {
      const cached = holdsCache.get(section.set.id);
      if (cached && section.element.querySelector('[data-carousel-hold]')) {
        void cached.then((holds) => { if (!disposed) section.carousel.showHolds(holds, options, usedHolds(section.set.id)); }, () => {});
      }
    });
  }, () => { /* Senza elenchi le tipologie restano "Non specificato". */ });
  void reload();
  return () => {
    disposed = true;
    observer?.disconnect();
    sections.forEach((section) => section.carousel.dispose());
    details.close();
    detailsDialog.remove();
    errors.dispose();
  };
}

/** Barra dei filtri con i suoi controlli. */
interface FilterBar {
  readonly element: HTMLElement;
  readonly count: HTMLElement;
  /** Allinea i controlli ai criteri correnti. */
  sync(criteria: SetFilterCriteria): void;
  /** Mostra i colori dei set come scorciatoie del filtro colore. */
  renderPresets(sets: readonly HoldSet[]): void;
  /** Registra il gestore dei cambiamenti dei filtri. */
  onChange(handler: (criteria: SetFilterCriteria) => void): void;
}

/** Costruisce la barra dei filtri: ricerca testuale e filtro colore con tolleranza. */
function buildFilterBar(): FilterBar {
  const element = createElement('section', 'set-filters');
  element.dataset.setFilters = '';
  element.setAttribute('aria-label', 'Filtri dei set');

  const search = createElement('label', 'filter-search');
  const searchIcon = createElement('span', 'filter-search-icon');
  searchIcon.setAttribute('aria-hidden', 'true');
  const searchInput = createElement('input');
  searchInput.type = 'search';
  searchInput.placeholder = 'Cerca per nome o descrizione';
  searchInput.autocomplete = 'off';
  searchInput.spellcheck = false;
  searchInput.dataset.setSearch = '';
  searchInput.setAttribute('aria-label', 'Cerca set per nome o descrizione');
  search.append(searchIcon, searchInput);

  const colorGroup = createElement('div', 'filter-color');
  colorGroup.dataset.colorFilter = '';
  colorGroup.setAttribute('role', 'group');
  colorGroup.setAttribute('aria-label', 'Filtro per colore');
  const pick = createElement('label', 'filter-color-pick');
  const colorInput = createElement('input');
  colorInput.type = 'color';
  colorInput.dataset.setColorFilter = '';
  colorInput.setAttribute('aria-label', 'Colore da cercare');
  const colorText = createElement('span', 'filter-color-text');
  const colorCaption = createElement('small', undefined, 'Colore');
  const colorValue = createElement('b', undefined, 'Qualsiasi');
  colorValue.dataset.setColorFilterValue = '';
  colorText.append(colorCaption, colorValue);
  pick.append(colorInput, colorText);

  const presets = createElement('div', 'filter-color-presets');
  presets.dataset.colorPresets = '';

  const range = createElement('label', 'filter-tolerance');
  const rangeCaption = createElement('span', 'filter-tolerance-caption');
  const rangeTitle = createElement('small', undefined, 'Somiglianza');
  const rangeOutput = createElement('output');
  rangeOutput.dataset.setColorToleranceLabel = '';
  rangeCaption.append(rangeTitle, rangeOutput);
  const rangeInput = createElement('input');
  rangeInput.type = 'range';
  rangeInput.min = String(COLOR_FILTER_MIN_TOLERANCE);
  rangeInput.max = String(COLOR_FILTER_MAX_TOLERANCE);
  rangeInput.step = '1';
  rangeInput.value = String(COLOR_FILTER_DEFAULT_TOLERANCE);
  rangeInput.dataset.setColorTolerance = '';
  rangeInput.setAttribute('aria-label', 'Tolleranza del filtro colore: a destra accetta colori più lontani');
  range.append(rangeCaption, rangeInput);

  const reset = createElement('button', 'filter-reset', 'Azzera');
  reset.type = 'button';
  reset.dataset.setColorReset = '';
  reset.setAttribute('aria-label', 'Azzera il filtro colore');
  colorGroup.append(pick, presets, range, reset);

  const count = createElement('p', 'filter-count');
  count.dataset.setResultCount = '';
  count.setAttribute('aria-live', 'polite');
  element.append(search, colorGroup, count);

  let current: SetFilterCriteria = EMPTY_SET_FILTER;
  let handler: (criteria: SetFilterCriteria) => void = () => {};
  /** Propaga i nuovi criteri alla vista. */
  const emit = (next: SetFilterCriteria): void => {
    current = next;
    handler(next);
  };
  searchInput.addEventListener('input', () => emit({ ...current, text: searchInput.value }));
  colorInput.addEventListener('input', () => emit({ ...current, color: colorInput.value.toUpperCase() }));
  rangeInput.addEventListener('input', () => emit({ ...current, tolerance: clampTolerance(Number(rangeInput.value)) }));
  reset.addEventListener('click', () => emit({ ...current, color: null, tolerance: COLOR_FILTER_DEFAULT_TOLERANCE }));

  return {
    element,
    count,
    sync: (criteria) => {
      current = criteria;
      if (searchInput.value !== criteria.text) searchInput.value = criteria.text;
      const active = criteria.color !== null;
      colorGroup.dataset.active = String(active);
      element.dataset.filtering = String(hasActiveFilters(criteria));
      colorInput.value = (criteria.color ?? FILTER_PLACEHOLDER_COLOR).toLowerCase();
      colorValue.textContent = criteria.color ?? 'Qualsiasi';
      colorGroup.style.setProperty('--filter-color', criteria.color ?? '#e6a25c');
      rangeInput.value = String(criteria.tolerance);
      rangeInput.disabled = !active;
      rangeOutput.textContent = toleranceLabel(criteria.tolerance);
      reset.hidden = !active;
      presets.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.colorPreset === criteria.color));
      });
    },
    renderPresets: (sets) => {
      const colors = [...new Set(sets.map((set) => set.color.toUpperCase()))].slice(0, 8);
      presets.replaceChildren(...colors.map((color) => {
        const button = createElement('button', 'filter-preset');
        button.type = 'button';
        button.dataset.colorPreset = color;
        button.style.setProperty('--preset-color', color);
        button.setAttribute('aria-label', `Filtra per colore ${color}`);
        button.setAttribute('aria-pressed', String(current.color === color));
        button.title = color;
        button.addEventListener('click', () => emit({ ...current, color }));
        return button;
      }));
      presets.hidden = colors.length === 0;
    },
    onChange: (next) => { handler = next; },
  };
}
