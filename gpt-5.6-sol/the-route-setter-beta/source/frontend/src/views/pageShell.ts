import { createElement } from '../app/dom';
import type { FlashNotice } from '../app/router';

/** Voce del percorso di navigazione mostrato nell'intestazione. */
export interface Crumb {
  readonly label: string;
  /** Hash di destinazione; assente per la pagina corrente. */
  readonly href?: string;
}

/** Elementi principali di una pagina dell'applicazione fuori dallo spazio di lavoro. */
export interface PageShell {
  readonly page: HTMLElement;
  readonly titleRow: HTMLElement;
  readonly actions: HTMLElement;
  readonly notice: HTMLElement;
  readonly content: HTMLElement;
}

/** Opzioni dell'intestazione di pagina. */
export interface PageShellOptions {
  readonly view: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly crumbs: readonly Crumb[];
  readonly lead?: string;
}

/** Costruisce lo scheletro comune (intestazione, percorso, titolo, avvisi, contenuto) senza usare HTML dinamico. */
export function createPageShell(root: HTMLElement, options: PageShellOptions): PageShell {
  const page = createElement('div', 'page');
  page.dataset.view = options.view;

  const header = createElement('header', 'page-header');
  const brand = createElement('a', 'brand', 'The Route Setter');
  brand.href = '#/';
  brand.dataset.navHome = '';
  const nav = createElement('nav', 'breadcrumbs');
  nav.setAttribute('aria-label', 'Percorso di navigazione');
  const list = createElement('ol');
  options.crumbs.forEach((crumb) => {
    const item = createElement('li');
    if (crumb.href) {
      const link = createElement('a', undefined, crumb.label);
      link.href = crumb.href;
      item.append(link);
    } else {
      const current = createElement('span', undefined, crumb.label);
      current.setAttribute('aria-current', 'page');
      item.append(current);
    }
    list.append(item);
  });
  nav.append(list);
  header.append(brand, nav);

  const main = createElement('main', 'page-main');
  main.setAttribute('aria-labelledby', 'page-title');
  const titleRow = createElement('div', 'page-title-row');
  const heading = createElement('div', 'page-heading');
  const title = createElement('h1', undefined, options.title);
  title.id = 'page-title';
  heading.append(createElement('p', 'eyebrow', options.eyebrow), title);
  if (options.lead) heading.append(createElement('p', 'page-lead', options.lead));
  const actions = createElement('div', 'page-actions');
  titleRow.append(heading, actions);

  const notice = createElement('p', 'page-notice');
  notice.dataset.pageNotice = '';
  notice.setAttribute('role', 'status');
  notice.hidden = true;

  const content = createElement('div', 'page-content');
  main.append(titleRow, notice, content);
  page.append(header, main);
  root.append(page);
  return { page, titleRow, actions, notice, content };
}

/** Mostra l'eventuale avviso ricevuto dalla vista precedente. */
export function showFlash(notice: HTMLElement, flash: FlashNotice | null): void {
  showNotice(notice, flash?.message ?? null, flash?.tone ?? 'info');
}

/** Mostra o nasconde un avviso di pagina; `tone` distingue errori da informazioni. */
export function showNotice(notice: HTMLElement, message: string | null, tone: 'info' | 'error' | 'success' = 'info'): void {
  notice.textContent = message ?? '';
  notice.hidden = !message;
  notice.dataset.tone = tone;
}
