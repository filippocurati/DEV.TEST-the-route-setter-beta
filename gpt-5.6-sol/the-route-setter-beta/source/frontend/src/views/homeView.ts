import { createElement } from '../app/dom';
import type { ViewContext } from '../app/router';
import { createPageShell, showFlash } from './pageShell';

/** Monta la home: scelta tra anagrafica dei set di prese e tracciatura. */
export function mountHomeView(root: HTMLElement, context: ViewContext): () => void {
  const shell = createPageShell(root, {
    view: 'home',
    eyebrow: 'Indoor climbing workspace',
    title: 'Cosa vuoi fare?',
    crumbs: [{ label: 'Home' }],
    lead: 'Gestisci i set di prese oppure apri lo spazio di tracciatura con il set che preferisci.',
  });
  showFlash(shell.notice, context.notice);

  const choices = createElement('div', 'home-choices');
  choices.append(
    homeChoice({
      href: '#/anagrafica',
      data: 'homeRegistry',
      eyebrow: 'Anagrafica',
      title: 'Anagrafica set prese',
      text: 'Crea set con nome, descrizione e colore, aggiungi le prese con tipologia e ancoraggio e controllane misure e collider.',
      icon: 'registry',
    }),
    homeChoice({
      href: '#/tracciatura',
      data: 'homeTracing',
      eyebrow: 'Parete',
      title: 'Tracciatura',
      text: 'Scegli un set e posiziona le sue prese sulla parete 3D, poi genera l’immagine guida.',
      icon: 'tracing',
    }),
  );
  shell.content.append(choices);
  return () => {};
}

/** Dati di una scheda di scelta della home. */
interface HomeChoice {
  readonly href: string;
  readonly data: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly text: string;
  readonly icon: 'registry' | 'tracing';
}

/** Crea una scheda-collegamento della home con icona decorativa. */
function homeChoice(choice: HomeChoice): HTMLAnchorElement {
  const link = createElement('a', 'home-choice');
  link.href = choice.href;
  link.dataset[choice.data] = '';
  const icon = createElement('span', `home-choice-icon home-choice-icon--${choice.icon}`);
  icon.setAttribute('aria-hidden', 'true');
  const body = createElement('span', 'home-choice-body');
  const title = createElement('span', 'home-choice-title', choice.title);
  title.id = `home-${choice.icon}-title`;
  const text = createElement('span', 'home-choice-text', choice.text);
  text.id = `home-${choice.icon}-text`;
  link.setAttribute('aria-labelledby', title.id);
  link.setAttribute('aria-describedby', text.id);
  body.append(createElement('span', 'eyebrow', choice.eyebrow), title, text);
  const arrow = createElement('span', 'home-choice-arrow', '→');
  arrow.setAttribute('aria-hidden', 'true');
  link.append(icon, body, arrow);
  return link;
}
