import { createElement } from '../app/dom';
import type { ViewContext } from '../app/view';
import { createPageShell, showFlash } from './pageShell';

/** Monta la home: vie (nuova via e anagrafica zone e vie) e prese (anagrafica dei set e tracciatura con un set). */
export function mountHomeView(root: HTMLElement, context: ViewContext): () => void {
  const shell = createPageShell(root, {
    view: 'home',
    eyebrow: 'Indoor climbing workspace',
    title: 'Cosa vuoi fare?',
    crumbs: [{ label: 'Home' }],
    lead: 'Traccia una nuova via o riaprila dall’anagrafica della palestra, gestisci i set di prese oppure apri lo spazio di tracciatura con il set che preferisci.',
  });
  showFlash(shell.notice, context.notice);
  // Esito lasciato da una vista dell'anagrafica vie (ad esempio dopo un reindirizzamento).
  const flash = context.takeFlash();
  if (flash) showFlash(shell.notice, { message: flash, tone: 'info' });

  const choices = createElement('div', 'home-choices');
  choices.append(
    homeChoice({
      href: '#/nuova-via',
      data: 'homeNewRoute',
      eyebrow: 'Vie',
      title: 'Nuova via',
      text: 'Scegli la zona, dai un nome alla via e inizia a posizionare le prese.',
      icon: 'route',
    }),
    homeChoice({
      href: '#/zone',
      data: 'homeRoutes',
      eyebrow: 'Vie',
      title: 'Anagrafica vie',
      text: 'Consulta zone e vie, riapri una via, gestisci revisioni e stati.',
      icon: 'routes',
    }),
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
  readonly icon: 'route' | 'routes' | 'registry' | 'tracing';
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
