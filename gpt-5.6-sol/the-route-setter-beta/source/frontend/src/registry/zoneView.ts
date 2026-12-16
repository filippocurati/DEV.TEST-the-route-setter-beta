import {
  deleteZone,
  fetchZone,
  fetchZoneRoutes,
  updateZone,
  uploadZonePhoto,
  type RouteSummary,
  type Zone,
} from '../api/routeApi';
import { confirmDialog, nameDescriptionDialog } from '../app/dialogs';
import { button, el, plural } from '../app/dom';
import { formatRoute } from '../app/router';
import { isHistorical, STATUS_LABELS } from '../app/statusRules';
import type { AppView, ViewContext } from '../app/view';
import { toAppError } from '../errors/AppError';
import { cardMedia, cardSection, createRegistryPage, placeholderText, statusBadge } from './registryPage';

/** Pagina di una zona: dati della zona, vie attive come schede e storico delle vie smontate. */
export function mountZoneView(container: HTMLElement, zoneId: string, context: ViewContext): AppView {
  const page = createRegistryPage(container, {
    view: 'zone',
    title: 'Zona',
    breadcrumbs: [{ label: 'Zone', route: { view: 'zones' } }, { label: 'Zona' }],
  });
  const controller = new AbortController();
  let disposed = false;
  let zone: Zone | null = null;

  /** Ricarica zona e vie. */
  async function load(): Promise<void> {
    page.content.replaceChildren(placeholderText('Caricamento vie...'));
    try {
      const [loadedZone, routes] = await Promise.all([
        fetchZone(zoneId, controller.signal),
        fetchZoneRoutes(zoneId, controller.signal),
      ]);
      if (disposed) return;
      zone = loadedZone;
      render(loadedZone, routes);
    } catch (error) {
      if (disposed) return;
      page.title.textContent = 'Zona non disponibile';
      page.content.replaceChildren(placeholderText('La zona richiesta non e disponibile.'));
      page.show(context.reporter.report(error, 'Zone', 'Impossibile caricare la zona.'), 'error');
    }
  }

  /** Disegna intestazione, azioni e schede delle vie. */
  function render(current: Zone, routes: readonly RouteSummary[]): void {
    page.title.textContent = current.name;
    page.root.querySelector('.breadcrumb > span:last-child')!.textContent = current.name;
    page.subtitle.hidden = !current.description;
    page.subtitle.textContent = current.description;
    const canDelete = routes.length === 0;
    page.actions.replaceChildren(
      button('Modifica zona', () => void editZone(), { variant: 'secondary', dataset: { editZone: '' } }),
      button('Elimina zona', () => void removeZone(), {
        variant: 'danger', disabled: !canDelete, dataset: { deleteZone: '' },
        title: canDelete ? 'Elimina la zona' : 'Una zona con vie non puo essere eliminata.',
      }),
    );

    const summary = el('div', { className: 'zone-summary' }, [
      cardMedia(current.photoUrl, `Foto della zona ${current.name}`, 'Nessuna foto della zona'),
      el('p', { className: 'card-meta', text: plural(routes.length, 'via', 'vie') }),
      canDelete ? null : el('p', { className: 'card-meta', text: 'La zona contiene vie: non puo essere eliminata.' }),
    ]);

    const active = routes.filter((route) => !isHistorical(route));
    const historical = routes.filter(isHistorical);
    const { section, grid } = cardSection('Vie', { routeList: '' });
    grid.append(...active.map(routeCard));
    const create = el('a', { className: 'card card-create', dataset: { newRoute: '' } }, [
      el('span', { className: 'card-create-icon', text: '+', attrs: { 'aria-hidden': 'true' } }),
      el('span', { className: 'card-title', text: 'Nuova via' }),
      el('span', { className: 'card-text', text: 'Crea una via in questa zona e inizia a tracciarla.' }),
    ]);
    create.href = formatRoute({ view: 'new-route', zoneId: current.id });
    grid.append(create);
    const sections: HTMLElement[] = [summary, section];
    if (historical.length > 0) {
      const history = cardSection('Storico', { routeHistory: '' });
      history.section.append(el('p', { className: 'card-meta', text: 'Vie smontate: restano consultabili ma non si modificano piu.' }));
      history.grid.append(...historical.map(routeCard));
      sections.push(history.section);
    }
    page.content.replaceChildren(...sections);
  }

  /** Modifica nome, descrizione e foto della zona. */
  async function editZone(): Promise<void> {
    if (!zone) return;
    const current = zone;
    const saved = await nameDescriptionDialog({
      title: 'Modifica zona',
      submitLabel: 'Salva zona',
      initial: { name: current.name, description: current.description },
      photo: { currentUrl: current.photoUrl },
      onSubmit: async (values) => {
        try {
          await updateZone(current.id, { name: values.name, description: values.description });
        } catch (error) {
          return toAppError(error, 'Impossibile aggiornare la zona.').publicMessage;
        }
        if (values.photo) {
          try {
            await uploadZonePhoto(current.id, values.photo);
          } catch (error) {
            return `Dati salvati, ma la foto non e stata salvata: ${toAppError(error, 'Impossibile salvare la foto della zona.').publicMessage}`;
          }
        }
        return null;
      },
    });
    if (saved && !disposed) {
      page.show('Zona aggiornata.');
      await load();
    }
  }

  /** Elimina la zona vuota dopo conferma. */
  async function removeZone(): Promise<void> {
    if (!zone) return;
    const confirmed = await confirmDialog({
      title: 'Eliminare la zona?',
      message: `La zona "${zone.name}" e la sua foto verranno eliminate definitivamente.`,
      confirmLabel: 'Elimina zona',
      danger: true,
    });
    if (!confirmed || disposed) return;
    try {
      await deleteZone(zone.id);
      context.navigate({ view: 'zones' }, { flash: `Zona "${zone.name}" eliminata.` });
    } catch (error) {
      if (!disposed) page.show(toAppError(error, 'Impossibile eliminare la zona.').publicMessage, 'error');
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

/** Scheda di una via: miniatura, nome, descrizione e stato. */
function routeCard(route: RouteSummary): HTMLElement {
  const meta = [plural(route.holdCount, 'presa', 'prese')];
  if (route.openRevision) {
    meta.push(`revisione ${route.openRevision.number} ${STATUS_LABELS[route.openRevision.status].toLowerCase()}`);
  }
  const card = el('a', { className: 'card', dataset: { routeId: route.id, routeStatus: route.status } }, [
    cardMedia(route.previewUrl, `Miniatura della via ${route.name}`, 'Nessuna miniatura'),
    el('div', { className: 'card-body' }, [
      el('div', { className: 'card-title-row' }, [
        el('h3', { className: 'card-title', text: route.name }),
        statusBadge(route.status),
      ]),
      route.description ? el('p', { className: 'card-text', text: route.description }) : null,
      el('p', { className: 'card-meta', text: meta.join(' · ') }),
    ]),
  ]);
  card.href = formatRoute({ view: 'route', routeId: route.id });
  return card;
}
