import {
  changeRevisionStatus,
  createRevision,
  deleteRevision,
  deleteRoute,
  fetchRoute,
  fetchZone,
  updateRoute,
  type RevisionStatus,
  type RevisionSummary,
  type RouteDetail,
} from '../api/routeApi';
import { httpStatusOf } from '../api/http';
import { confirmDialog, nameDescriptionDialog } from '../app/dialogs';
import { button, el, formatDateTime, plural } from '../app/dom';
import { formatRoute } from '../app/router';
import { chainLabel, revisionActions, routeActions, STATUS_LABELS, type ActionRule } from '../app/statusRules';
import type { AppView, ViewContext } from '../app/view';
import { toAppError } from '../errors/AppError';
import { cardMedia, createRegistryPage, link, placeholderText, statusBadge } from './registryPage';

/** Dettaglio di una via: dati modificabili, revisioni con anteprima e stato, azioni di stato. */
export function mountRouteDetailView(container: HTMLElement, routeId: string, context: ViewContext): AppView {
  const page = createRegistryPage(container, {
    view: 'route',
    title: 'Via',
    breadcrumbs: [{ label: 'Zone', route: { view: 'zones' } }, { label: 'Zona' }, { label: 'Via' }],
  });
  const controller = new AbortController();
  let disposed = false;
  let route: RouteDetail | null = null;
  let working = false;

  /** Carica la via e il nome della zona per il percorso di navigazione. */
  async function load(): Promise<void> {
    page.content.replaceChildren(placeholderText('Caricamento via...'));
    try {
      const detail = await fetchRoute(routeId, controller.signal);
      if (disposed) return;
      render(detail);
      const zone = await fetchZone(detail.zoneId, controller.signal).catch(() => null);
      if (disposed || !zone) return;
      const crumbs = page.root.querySelectorAll('.breadcrumb > a, .breadcrumb > span:not(.breadcrumb-separator)');
      const zoneCrumb = crumbs[2];
      if (zoneCrumb) zoneCrumb.replaceWith(link(zone.name, { view: 'zone', zoneId: zone.id }));
    } catch (error) {
      if (disposed) return;
      page.title.textContent = 'Via non disponibile';
      page.content.replaceChildren(placeholderText('La via richiesta non e disponibile.'));
      page.show(context.reporter.report(error, 'Route', 'Impossibile caricare la via.'), 'error');
    }
  }

  /** Disegna intestazione, azioni della via ed elenco delle revisioni, dalla piu recente. */
  function render(detail: RouteDetail): void {
    route = detail;
    page.title.textContent = detail.name;
    const lastCrumb = page.root.querySelector('.breadcrumb > span:last-child');
    if (lastCrumb) lastCrumb.textContent = detail.name;
    page.subtitle.hidden = !detail.description;
    page.subtitle.textContent = detail.description;
    const actions = routeActions(detail);
    page.actions.replaceChildren(
      button('Modifica dati', () => void editRoute(), { variant: 'secondary', dataset: { editRoute: '' } }),
      ruleButton('Crea nuova revisione', actions.createRevision, () => void newRevision(), 'primary', { createRevision: '' }),
      ruleButton('Elimina via', actions.remove, () => void removeRoute(), 'danger', { deleteRoute: '' }),
    );

    const chain = chainLabel(detail.chainNumber);
    const status = el('div', { className: 'route-status-line' }, [
      chain ? el('span', { className: 'chain-badge', text: chain, dataset: { chainNumber: detail.chainNumber } }) : null,
      el('span', { text: 'Stato della via:' }),
      statusBadge(detail.status),
      detail.openRevision
        ? el('span', { className: 'card-meta', text: `Revisione ${detail.openRevision.number} ${STATUS_LABELS[detail.openRevision.status].toLowerCase()}` })
        : null,
    ]);
    status.dataset.routeStatus = detail.status;
    const notes: HTMLElement[] = [];
    if (actions.createRevision.reason && detail.revisions.some((revision) => revision.status === 'Montata' || revision.status === 'Smontata')) {
      notes.push(el('p', { className: 'card-meta', text: actions.createRevision.reason }));
    }
    const list = el('div', { className: 'revision-list', dataset: { revisionList: '' } },
      [...detail.revisions].sort((a, b) => b.number - a.number).map((revision) => revisionCard(detail, revision)));
    page.content.replaceChildren(status, ...notes, el('h2', { text: 'Revisioni' }), list);
  }

  /** Scheda di una revisione con anteprima, stato, storico e azioni ammesse. */
  function revisionCard(detail: RouteDetail, revision: RevisionSummary): HTMLElement {
    const rules = revisionActions(detail, revision);
    const editor = { view: 'editor' as const, routeId: detail.id, revision: revision.number };
    const actions = el('div', { className: 'revision-actions' });
    if (rules.edit) {
      const open = el('a', { className: 'button-link', text: 'Apri l\'editor', dataset: { openRevision: String(revision.number) } });
      open.href = formatRoute(editor);
      actions.append(open);
    } else {
      const view = el('a', { className: 'button-link secondary', text: 'Visualizza', dataset: { openRevision: String(revision.number) } });
      view.href = formatRoute(editor);
      actions.append(view);
    }
    if (rules.mount.allowed) actions.append(button('Monta', () => void transition(revision, 'Montata'), { dataset: { mount: '' } }));
    if (rules.reopen.allowed) {
      actions.append(button('Riapri', () => void transition(revision, 'InCorso'), { variant: 'secondary', dataset: { reopen: '' } }));
    }
    if (revision.status === 'Montata') {
      actions.append(ruleButton('Smonta', rules.unmount, () => void transition(revision, 'Smontata'), 'danger', { unmount: '' }));
    }
    if (rules.remove.allowed) {
      actions.append(button('Elimina revisione', () => void removeRevision(revision), { variant: 'danger', dataset: { deleteRevision: '' } }));
    }
    const meta = [plural(revision.holdCount, 'presa', 'prese'), `aggiornata il ${formatDateTime(revision.updatedAt)}`];
    const history = el('ol', { className: 'status-history' }, revision.statusHistory.map((change) =>
      el('li', { text: `${STATUS_LABELS[change.status]} · ${formatDateTime(change.at)}` })));
    return el('article', {
      className: 'revision-card',
      dataset: { revision: String(revision.number), revisionStatus: revision.status },
    }, [
      cardMedia(revision.previewUrl, `Miniatura della revisione ${revision.number}`, 'Nessuna miniatura'),
      el('div', { className: 'card-body' }, [
        el('div', { className: 'card-title-row' }, [
          el('h3', { className: 'card-title', text: `Revisione ${revision.number}` }),
          statusBadge(revision.status),
        ]),
        el('p', { className: 'card-meta', text: meta.join(' · ') }),
        revision.supersededBy
          ? el('p', { className: 'card-meta', text: `Sostituita in parete dalla revisione ${revision.supersededBy}.`, dataset: { supersededBy: String(revision.supersededBy) } })
          : null,
        rules.complete
          ? el('p', { className: 'card-meta', text: 'Per completarla aprila nell\'editor: il controllo delle prese richiede la parete 3D.' })
          : null,
        history,
        actions,
      ]),
    ]);
  }

  /** Esegue una transizione di stato con le conferme necessarie, poi ridisegna. */
  async function transition(revision: RevisionSummary, target: RevisionStatus): Promise<void> {
    if (!route || working) return;
    const current = route;
    if (target === 'Montata') {
      const mounted = current.revisions.find((candidate) => candidate.status === 'Montata');
      const confirmed = await confirmDialog({
        title: `Montare la revisione ${revision.number}?`,
        message: mounted
          ? `La revisione ${mounted.number} ora montata diventera smontata. La revisione montata non sara piu modificabile: per cambiarla si crea una nuova revisione.`
          : 'La revisione montata non sara piu modificabile: per cambiarla si crea una nuova revisione.',
        confirmLabel: 'Monta',
      });
      if (!confirmed) return;
    } else if (target === 'Smontata') {
      const confirmed = await confirmDialog({
        title: 'Smontare la via?',
        message: 'La via smontata resta solo come storico: non si potranno creare nuove revisioni.',
        confirmLabel: 'Smonta',
        danger: true,
      });
      if (!confirmed) return;
    }
    await act(async () => {
      const updated = await changeRevisionStatus(current.id, revision.number, target, revision.version);
      if (disposed) return;
      render(updated);
      page.show(`Revisione ${revision.number}: ${STATUS_LABELS[target].toLowerCase()}.`);
    }, 'Impossibile cambiare lo stato della via.');
  }

  /** Crea una nuova revisione dalla montata e la apre nell'editor. */
  async function newRevision(): Promise<void> {
    if (!route) return;
    const current = route;
    await act(async () => {
      const created = await createRevision(current.id);
      context.navigate({ view: 'editor', routeId: current.id, revision: created.number },
        { flash: `Revisione ${created.number} creata dalla revisione montata.` });
    }, 'Impossibile creare la nuova revisione.');
  }

  /** Modifica nome, numero della catena e descrizione della via. */
  async function editRoute(): Promise<void> {
    if (!route) return;
    const current = route;
    await nameDescriptionDialog({
      title: 'Modifica via',
      submitLabel: 'Salva dati',
      initial: { name: current.name, description: current.description },
      chainNumber: { initial: current.chainNumber },
      onSubmit: async (values) => {
        try {
          const updated = await updateRoute(current.id, {
            name: values.name, description: values.description, chainNumber: values.chainNumber,
          });
          if (!disposed) {
            render(updated);
            page.show('Dati della via aggiornati.');
          }
          return null;
        } catch (error) {
          return toAppError(error, 'Impossibile aggiornare la via.').publicMessage;
        }
      },
    });
  }

  /** Elimina la via dopo conferma. */
  async function removeRoute(): Promise<void> {
    if (!route) return;
    const current = route;
    const confirmed = await confirmDialog({
      title: 'Eliminare la via?',
      message: `La via "${current.name}" e tutte le sue revisioni verranno eliminate definitivamente.`,
      confirmLabel: 'Elimina via',
      danger: true,
    });
    if (!confirmed) return;
    await act(async () => {
      await deleteRoute(current.id);
      context.navigate({ view: 'zone', zoneId: current.zoneId }, { flash: `Via "${current.name}" eliminata.` });
    }, 'Impossibile eliminare la via.');
  }

  /** Elimina una revisione aperta dopo conferma. */
  async function removeRevision(revision: RevisionSummary): Promise<void> {
    if (!route) return;
    const current = route;
    const confirmed = await confirmDialog({
      title: `Eliminare la revisione ${revision.number}?`,
      message: 'Le modifiche di questa revisione andranno perse; la revisione montata resta invariata.',
      confirmLabel: 'Elimina revisione',
      danger: true,
    });
    if (!confirmed) return;
    await act(async () => {
      await deleteRevision(current.id, revision.number);
      if (disposed) return;
      page.show(`Revisione ${revision.number} eliminata.`);
      render(await fetchRoute(current.id, controller.signal));
    }, 'Impossibile eliminare la revisione.');
  }

  /** Esegue un'azione mostrando il messaggio del server in caso di rifiuto. */
  async function act(operation: () => Promise<void>, fallback: string): Promise<void> {
    if (working) return;
    working = true;
    page.root.dataset.busy = 'true';
    try {
      await operation();
    } catch (error) {
      // I rifiuti previsti (regole di stato, versione) non sono guasti da registrare.
      const status = httpStatusOf(error);
      const message = status === 400 || status === 404 || status === 409
        ? toAppError(error, fallback).publicMessage
        : context.reporter.report(error, 'RouteAction', fallback);
      if (!disposed) page.show(message, 'error');
    } finally {
      working = false;
      delete page.root.dataset.busy;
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

/** Pulsante abilitato secondo una regola; se negato mostra il motivo come suggerimento. */
function ruleButton(
  label: string,
  rule: ActionRule,
  onClick: () => void,
  variant: 'primary' | 'secondary' | 'danger',
  dataset: Record<string, string>,
): HTMLButtonElement {
  return button(label, onClick, { variant, disabled: !rule.allowed, title: rule.reason ?? undefined, dataset });
}
