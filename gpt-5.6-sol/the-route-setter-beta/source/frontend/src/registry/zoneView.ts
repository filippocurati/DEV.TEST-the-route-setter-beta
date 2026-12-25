import { fetchHoldSets, type HoldSet } from '../api/holdSetApi';
import { createRevision, fetchZone, fetchZoneRoutes, type RouteSummary, type Zone } from '../api/routeApi';
import { httpStatusOf } from '../api/http';
import { button, createColorSwatch, el, plural } from '../app/dom';
import { formatRoute } from '../app/router';
import { cardNewRevisionRule, chainLabel, editorRevisionOf, isHistorical, STATUS_LABELS } from '../app/statusRules';
import type { AppView, ViewContext } from '../app/view';
import { toAppError } from '../errors/AppError';
import { cardMedia, cardSection, createRegistryPage, placeholderText, statusBadge } from './registryPage';
import { hasPreviousRevisions, openRevisionPreviewsDialog } from './revisionPreviewsDialog';

/**
 * Pagina di una zona: il nome come titolo, le vie attive come schede e lo storico delle vie smontate.
 * Foto e gestione della zona (modifica, eliminazione) stanno nelle schede dell'elenco zone.
 */
export function mountZoneView(container: HTMLElement, zoneId: string, context: ViewContext): AppView {
  const page = createRegistryPage(container, {
    view: 'zone',
    title: 'Zona',
    breadcrumbs: [{ label: 'Tracciatura', route: { view: 'zones' } }, { label: 'Zona' }],
  });
  const controller = new AbortController();
  let disposed = false;

  /** Ricarica zona e vie. */
  async function load(): Promise<void> {
    page.content.replaceChildren(placeholderText('Caricamento vie...'));
    try {
      const [zone, routes, sets] = await Promise.all([
        fetchZone(zoneId, controller.signal),
        fetchZoneRoutes(zoneId, controller.signal),
        // Il nome del set e un'informazione in piu: se manca, le vie restano consultabili.
        fetchHoldSets(controller.signal).catch((error: unknown): readonly HoldSet[] => {
          if (!disposed) context.reporter.report(error, 'Zone', 'Impossibile caricare i set di prese.');
          return [];
        }),
      ]);
      if (!disposed) render(zone, routes, new Map(sets.map((set) => [set.id, set])));
    } catch (error) {
      if (disposed) return;
      page.title.textContent = 'Zona non disponibile';
      page.content.replaceChildren(placeholderText('La zona richiesta non e disponibile.'));
      page.show(context.reporter.report(error, 'Zone', 'Impossibile caricare la zona.'), 'error');
    }
  }

  /** Disegna il titolo e le schede delle vie. */
  function render(zone: Zone, routes: readonly RouteSummary[], sets: ReadonlyMap<string, HoldSet>): void {
    page.title.textContent = zone.name;
    page.root.querySelector('.breadcrumb > span:last-child')!.textContent = zone.name;

    const active = routes.filter((route) => !isHistorical(route));
    const historical = routes.filter(isHistorical);
    const { section, grid } = cardSection('Vie', { routeList: '' });
    grid.append(...active.map((route) => routeCard(route, sets, newRevision)));
    const create = el('a', { className: 'card card-create', dataset: { newRoute: '' } }, [
      el('span', { className: 'card-create-icon', text: '+', attrs: { 'aria-hidden': 'true' } }),
      el('span', { className: 'card-title', text: 'Nuova via' }),
      el('span', { className: 'card-text', text: 'Scegli il set di prese e traccia una via in questa zona.' }),
    ]);
    create.href = formatRoute({ view: 'new-route', zoneId: zone.id });
    grid.append(create);
    const sections: HTMLElement[] = [section];
    if (historical.length > 0) {
      const history = cardSection('Storico', { routeHistory: '' });
      history.section.append(el('p', { className: 'card-meta', text: 'Vie smontate: restano consultabili ma non si modificano piu.' }));
      history.grid.append(...historical.map((route) => routeCard(route, sets, newRevision)));
      sections.push(history.section);
    }
    page.content.replaceChildren(...sections);
  }

  /** Crea la nuova revisione dalla montata e la apre subito nell'editor. */
  async function newRevision(route: RouteSummary, trigger: HTMLButtonElement): Promise<void> {
    if (trigger.disabled) return;
    trigger.disabled = true;
    try {
      const created = await createRevision(route.id);
      if (disposed) return;
      context.navigate({ view: 'editor', routeId: route.id, revision: created.number },
        { flash: `Revisione ${created.number} creata dalla revisione montata.` });
    } catch (error) {
      if (disposed) return;
      trigger.disabled = false;
      // I rifiuti previsti (revisione gia aperta da un'altra sessione) non sono guasti da registrare.
      const status = httpStatusOf(error);
      page.show(status === 404 || status === 409
        ? toAppError(error, 'Impossibile creare la nuova revisione.').publicMessage
        : context.reporter.report(error, 'RouteAction', 'Impossibile creare la nuova revisione.'), 'error');
    }
  }

  void load();
  const flash = context.takeFlash();
  if (flash) page.show(flash);
  return {
    dispose: () => {
      disposed = true;
      controller.abort();
    },
    notify: (message) => page.show(message, 'error'),
  };
}

/**
 * Scheda di una via: miniatura, catena, nome, descrizione, set di prese e stato; apre direttamente l'editor.
 * "Nuova revisione" (solo via montata) la crea e apre l'editor; "Lista revisioni" mostra
 * le anteprime delle revisioni precedenti in un modale.
 */
function routeCard(
  route: RouteSummary,
  sets: ReadonlyMap<string, HoldSet>,
  onNewRevision: (route: RouteSummary, trigger: HTMLButtonElement) => Promise<void>,
): HTMLElement {
  const set = route.holdSetId === null ? undefined : sets.get(route.holdSetId);
  const meta = [plural(route.holdCount, 'presa', 'prese')];
  if (route.openRevision) {
    meta.push(`revisione ${route.openRevision.number} ${STATUS_LABELS[route.openRevision.status].toLowerCase()}`);
  }
  const chain = chainLabel(route.chainNumber);
  const open = el('a', { className: 'card-link', dataset: { openRoute: route.id } }, [
    cardMedia(route.previewUrl, `Miniatura della via ${route.name}`, 'Nessuna miniatura'),
    el('div', { className: 'card-body' }, [
      chain ? el('span', { className: 'chain-badge', text: chain, dataset: { chainNumber: route.chainNumber } }) : null,
      el('div', { className: 'card-title-row' }, [
        el('h3', { className: 'card-title', text: route.name }),
        statusBadge(route.status),
      ]),
      route.description ? el('p', { className: 'card-text', text: route.description }) : null,
      set ? el('p', { className: 'route-set', dataset: { routeSet: set.id } }, [createColorSwatch(set.color), el('span', { text: set.name })]) : null,
      el('p', { className: 'card-meta', text: meta.join(' · ') }),
    ]),
  ]);
  open.href = formatRoute({ view: 'editor', routeId: route.id, revision: editorRevisionOf(route) });
  const rule = cardNewRevisionRule(route);
  const create: HTMLButtonElement = button('Nuova revisione', () => void onNewRevision(route, create), {
    dataset: { newRevision: '' },
    disabled: !rule.allowed,
    title: rule.reason ?? undefined,
    attrs: { 'aria-label': `Nuova revisione della via ${route.name}` },
  });
  const previous = hasPreviousRevisions(route);
  const list = button('Lista revisioni', () => void openRevisionPreviewsDialog(route), {
    variant: 'secondary',
    dataset: { listRevisions: '' },
    disabled: !previous,
    title: previous ? undefined : 'La via non ha revisioni precedenti.',
    attrs: { 'aria-label': `Lista delle revisioni precedenti della via ${route.name}` },
  });
  const actions = el('div', { className: 'card-actions' }, [create, list]);
  return el('article', { className: 'card route-card', dataset: { routeId: route.id, routeStatus: route.status } }, [open, actions]);
}
