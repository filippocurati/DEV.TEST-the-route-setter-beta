import type { RevisionStatus } from '../api/routeApi';
import { isApiResourcePath } from '../api/routeApi';
import { apiImage, el } from '../app/dom';
import { formatRoute, type AppRoute } from '../app/router';
import { STATUS_LABELS } from '../app/statusRules';

/** Voce del percorso di navigazione in testa alla pagina. */
export interface Breadcrumb {
  readonly label: string;
  readonly route?: AppRoute;
}

/** Struttura comune delle pagine dell'anagrafica. */
export interface RegistryPage {
  readonly root: HTMLElement;
  readonly title: HTMLElement;
  readonly subtitle: HTMLElement;
  readonly actions: HTMLElement;
  readonly feedback: HTMLElement;
  readonly content: HTMLElement;
  /** Mostra un messaggio; `error` lo evidenzia come errore. */
  show(message: string, kind?: 'info' | 'error'): void;
}

/** Crea l'intelaiatura di una pagina dell'anagrafica nel contenitore applicativo. */
export function createRegistryPage(container: HTMLElement, options: {
  readonly view: string;
  readonly title: string;
  readonly breadcrumbs?: readonly Breadcrumb[];
}): RegistryPage {
  const title = el('h1', { text: options.title, attrs: { id: 'page-title' } });
  const subtitle = el('p', { className: 'registry-subtitle' });
  subtitle.hidden = true;
  const actions = el('div', { className: 'registry-actions' });
  const feedback = el('p', { className: 'registry-feedback', attrs: { 'aria-live': 'polite' }, dataset: { registryFeedback: '' } });
  const content = el('div', { className: 'registry-content' });
  const crumbs = el('nav', { className: 'breadcrumb', attrs: { 'aria-label': 'Percorso' } }, [
    link('The Route Setter', { view: 'home' }),
    ...(options.breadcrumbs ?? []).flatMap((crumb) => [
      el('span', { className: 'breadcrumb-separator', text: '›', attrs: { 'aria-hidden': 'true' } }),
      crumb.route ? link(crumb.label, crumb.route) : el('span', { text: crumb.label }),
    ]),
  ]);
  const root = el('div', { className: 'registry', dataset: { registryView: options.view } }, [
    el('header', { className: 'registry-header' }, [
      el('div', { className: 'registry-heading' }, [crumbs, title, subtitle]),
      actions,
    ]),
    feedback,
    content,
  ]);
  container.append(root);
  return {
    root, title, subtitle, actions, feedback, content,
    show: (message, kind = 'info') => {
      feedback.textContent = message;
      feedback.dataset.kind = kind;
    },
  };
}

/** Collegamento interno verso una vista dell'applicazione. */
export function link(label: string, route: AppRoute, className = ''): HTMLAnchorElement {
  const anchor = el('a', { text: label, className });
  anchor.href = formatRoute(route);
  return anchor;
}

/** Etichetta colorata dello stato di una revisione. */
export function statusBadge(status: RevisionStatus): HTMLElement {
  return el('span', { className: 'status-badge', text: STATUS_LABELS[status], dataset: { status } });
}

/** Area immagine di una scheda: foto o miniatura dal server, oppure segnaposto testuale. */
export function cardMedia(url: string | null, alt: string, placeholder: string): HTMLElement {
  const media = el('div', { className: 'card-media' });
  if (url && isApiResourcePath(url)) {
    const image = apiImage(url, alt);
    image.addEventListener('error', () => media.replaceChildren(el('span', { text: placeholder })), { once: true });
    media.append(image);
  } else {
    media.append(el('span', { text: placeholder }));
  }
  return media;
}

/** Sezione con titolo e griglia di schede. */
export function cardSection(title: string, dataset: Record<string, string>): { section: HTMLElement; grid: HTMLElement } {
  const grid = el('div', { className: 'card-grid' });
  const section = el('section', { className: 'card-section', dataset }, [el('h2', { text: title }), grid]);
  return { section, grid };
}

/** Messaggio di caricamento o di stato vuoto all'interno del contenuto. */
export function placeholderText(text: string): HTMLElement {
  return el('p', { className: 'registry-placeholder', text });
}
