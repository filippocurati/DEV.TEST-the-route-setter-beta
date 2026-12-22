import { fetchZone, fetchZoneRoutes, type RouteSummary, type Zone } from '../api/routeApi';
import { button, el, plural } from '../app/dom';
import { formatRoute } from '../app/router';
import { chainLabel, editorRevisionOf, isHistorical, STATUS_LABELS } from '../app/statusRules';
import type { AppView, ViewContext } from '../app/view';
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
    breadcrumbs: [{ label: 'Zone', route: { view: 'zones' } }, { label: 'Zona' }],
  });
  const controller = new AbortController();
  let disposed = false;

  /** Ricarica zona e vie. */
  async function load(): Promise<void> {
    page.content.replaceChildren(placeholderText('Caricamento vie...'));
    try {
      const [zone, routes] = await Promise.all([
        fetchZone(zoneId, controller.signal),
        fetchZoneRoutes(zoneId, controller.signal),
      ]);
      if (!disposed) render(zone, routes);
    } catch (error) {
      if (disposed) return;
      page.title.textContent = 'Zona non disponibile';
      page.content.replaceChildren(placeholderText('La zona richiesta non e disponibile.'));
      page.show(context.reporter.report(error, 'Zone', 'Impossibile caricare la zona.'), 'error');
    }
  }

  /** Disegna il titolo e le schede delle vie. */
  function render(zone: Zone, routes: readonly RouteSummary[]): void {
    page.title.textContent = zone.name;
    page.root.querySelector('.breadcrumb > span:last-child')!.textContent = zone.name;

    const active = routes.filter((route) => !isHistorical(route));
    const historical = routes.filter(isHistorical);
    const { section, grid } = cardSection('Vie', { routeList: '' });
    grid.append(...active.map(routeCard));
    const create = el('a', { className: 'card card-create', dataset: { newRoute: '' } }, [
      el('span', { className: 'card-create-icon', text: '+', attrs: { 'aria-hidden': 'true' } }),
      el('span', { className: 'card-title', text: 'Nuova via' }),
      el('span', { className: 'card-text', text: 'Crea una via in questa zona e inizia a tracciarla.' }),
    ]);
    create.href = formatRoute({ view: 'new-route', zoneId: zone.id });
    grid.append(create);
    const sections: HTMLElement[] = [section];
    if (historical.length > 0) {
      const history = cardSection('Storico', { routeHistory: '' });
      history.section.append(el('p', { className: 'card-meta', text: 'Vie smontate: restano consultabili ma non si modificano piu.' }));
      history.grid.append(...historical.map(routeCard));
      sections.push(history.section);
    }
    page.content.replaceChildren(...sections);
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
 * Scheda di una via: miniatura, catena, nome, descrizione e stato; apre direttamente l'editor.
 * Se la via ha revisioni precedenti, "Mostra revisioni" ne apre le sole anteprime in un modale.
 */
function routeCard(route: RouteSummary): HTMLElement {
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
      el('p', { className: 'card-meta', text: meta.join(' · ') }),
    ]),
  ]);
  open.href = formatRoute({ view: 'editor', routeId: route.id, revision: editorRevisionOf(route) });
  const actions = el('div', { className: 'card-actions' });
  if (hasPreviousRevisions(route)) {
    actions.append(button('Mostra revisioni', () => void openRevisionPreviewsDialog(route), {
      variant: 'secondary',
      dataset: { showRevisions: '' },
      attrs: { 'aria-label': `Mostra le revisioni precedenti della via ${route.name}` },
    }));
  }
  return el('article', { className: 'card route-card', dataset: { routeId: route.id, routeStatus: route.status } }, [open, actions]);
}
