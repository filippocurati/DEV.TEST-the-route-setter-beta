import { fetchRoute, type RevisionSummary, type RouteSummary } from '../api/routeApi';
import { createDialog } from '../app/dialogs';
import { button, el, formatDateTime } from '../app/dom';
import { editorRevisionOf, STATUS_LABELS } from '../app/statusRules';
import { toAppError } from '../errors/AppError';
import { cardMedia, statusBadge } from './registryPage';

/** Revisioni precedenti a quella che la scheda della via apre nell'editor, dalla piu recente. */
export function previousRevisions(revisions: readonly RevisionSummary[], editorRevision: number): RevisionSummary[] {
  return revisions.filter((revision) => revision.number < editorRevision).sort((left, right) => right.number - left.number);
}

/** Indica se la scheda della via ha revisioni precedenti da mostrare. */
export function hasPreviousRevisions(route: Pick<RouteSummary, 'openRevision' | 'currentRevision'>): boolean {
  // Le revisioni sono numerate da 1 e solo l'ultima aperta si elimina: sotto quella dell'editor ce ne sono sempre.
  return editorRevisionOf(route) > 1;
}

/**
 * Modale "Lista revisioni" con le anteprime delle revisioni precedenti della via: solo immagini, nessun accesso
 * all'editor. "Dettagli" (o un clic sull'anteprima) ingrandisce il modale sull'immagine della revisione;
 * "Torna alle revisioni" ripristina l'elenco.
 */
export function openRevisionPreviewsDialog(route: RouteSummary): Promise<void> {
  return new Promise((resolve) => {
    const controller = new AbortController();
    const { dialog, body, close } = createDialog(`Lista revisioni di ${route.name}`, () => {
      controller.abort();
      resolve();
    });
    dialog.classList.add('revision-previews-dialog');
    dialog.dataset.revisionPreviews = route.id;
    const content = el('div', { className: 'revision-previews', dataset: { revisionPreviewsContent: '' } });
    const closeButton = button('Chiudi', () => close(), { variant: 'secondary', dataset: { closeRevisionPreviews: '' } });
    body.append(content, el('div', { className: 'dialog-actions' }, [closeButton]));
    content.append(el('p', { className: 'registry-placeholder', text: 'Caricamento revisioni...' }));
    let revisions: RevisionSummary[] = [];

    /** Elenco delle anteprime a griglia, modale di dimensione normale. */
    const showList = (): void => {
      dialog.classList.remove('expanded');
      delete dialog.dataset.expandedRevision;
      if (revisions.length === 0) {
        content.replaceChildren(el('p', { className: 'registry-placeholder', text: 'La via non ha revisioni precedenti.' }));
        return;
      }
      content.replaceChildren(el('div', { className: 'revision-preview-grid' }, revisions.map((revision) => {
        const open = el('button', {
          className: 'revision-preview-open',
          attrs: { type: 'button', 'aria-label': `Ingrandisci l'anteprima della revisione ${revision.number}` },
          dataset: { previewRevision: String(revision.number) },
        }, [cardMedia(revision.previewUrl, `Anteprima della revisione ${revision.number}`, 'Nessuna anteprima')]);
        open.disabled = !revision.previewUrl;
        open.addEventListener('click', () => showLarge(revision));
        const details = button('Dettagli', () => showLarge(revision), {
          variant: 'secondary',
          dataset: { revisionDetails: String(revision.number) },
          disabled: !revision.previewUrl,
          title: revision.previewUrl ? undefined : 'La revisione non ha un\'anteprima.',
          attrs: { 'aria-label': `Dettagli della revisione ${revision.number}` },
        });
        return el('figure', { className: 'revision-preview', dataset: { revisionPreview: String(revision.number) } }, [
          open,
          el('figcaption', {}, [
            el('span', { className: 'card-title', text: `Revisione ${revision.number}` }),
            statusBadge(revision.status),
            el('span', { className: 'card-meta', text: formatDateTime(revision.updatedAt) }),
            details,
          ]),
        ]);
      })));
      content.querySelector<HTMLButtonElement>('.revision-preview-open:not(:disabled)')?.focus();
    };

    /** Anteprima di una revisione a tutto modale, ingrandito. */
    const showLarge = (revision: RevisionSummary): void => {
      dialog.classList.add('expanded');
      dialog.dataset.expandedRevision = String(revision.number);
      const back = button('Torna alle revisioni', showList, { variant: 'secondary', dataset: { backToRevisions: '' } });
      content.replaceChildren(
        el('div', { className: 'revision-preview-large-heading' }, [
          el('span', { className: 'card-title', text: `Revisione ${revision.number} · ${STATUS_LABELS[revision.status]}` }),
          back,
        ]),
        el('div', { className: 'revision-preview-large' }, [
          cardMedia(revision.previewUrl, `Anteprima ingrandita della revisione ${revision.number}`, 'Nessuna anteprima'),
        ]),
      );
      back.focus();
    };

    void (async () => {
      try {
        const detail = await fetchRoute(route.id, controller.signal);
        if (controller.signal.aborted) return;
        revisions = previousRevisions(detail.revisions, editorRevisionOf(detail));
        showList();
      } catch (error) {
        if (controller.signal.aborted) return;
        content.replaceChildren(el('p', {
          className: 'form-error',
          text: toAppError(error, 'Impossibile caricare le revisioni della via.').publicMessage,
        }));
      }
    })();
  });
}
