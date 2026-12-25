import { createElement } from '../app/dom';
import type { ViewContext } from '../app/view';
import { createPageShell, showFlash } from './pageShell';

/** Monta la home: due sole schede, il magazzino delle prese e la tracciatura delle vie. */
export function mountHomeView(root: HTMLElement, context: ViewContext): () => void {
  const shell = createPageShell(root, {
    view: 'home',
    eyebrow: 'Indoor climbing workspace',
    title: 'Cosa vuoi fare?',
    crumbs: [{ label: 'Home' }],
  });
  showFlash(shell.notice, context.notice);
  // Esito lasciato da una vista dell'anagrafica vie (ad esempio dopo un reindirizzamento).
  const flash = context.takeFlash();
  if (flash) showFlash(shell.notice, { message: flash, tone: 'info' });

  const choices = createElement('div', 'home-choices');
  choices.append(
    homeChoice({
      href: '#/anagrafica',
      key: 'registry',
      title: 'Magazzino prese',
      text: 'I set di prese della palestra: crea i set, carica le prese e controllane misure e dati.',
      logo: REGISTRY_LOGO,
    }),
    homeChoice({
      href: '#/zone',
      key: 'tracing',
      title: 'Tracciatura',
      text: 'Le vie della palestra: scegli la zona, guarda le sue vie e traccianne di nuove con il set che preferisci.',
      logo: TRACING_LOGO,
    }),
  );
  shell.content.append(choices);
  return () => {};
}

/** Dati di una scheda della home. */
interface HomeChoice {
  readonly href: string;
  readonly key: 'registry' | 'tracing';
  readonly title: string;
  readonly text: string;
  /** Markup SVG statico del logo. */
  readonly logo: string;
}

/** Crea una scheda della home: l'intera scheda e il collegamento, senza pulsanti interni. */
function homeChoice(choice: HomeChoice): HTMLAnchorElement {
  const link = createElement('a', `home-choice home-choice--${choice.key}`);
  link.href = choice.href;
  link.dataset.homeChoice = choice.key;
  const logo = createElement('span', 'home-choice-logo');
  logo.setAttribute('aria-hidden', 'true');
  logo.innerHTML = choice.logo;
  const title = createElement('span', 'home-choice-title', choice.title);
  title.id = `home-${choice.key}-title`;
  const text = createElement('span', 'home-choice-text', choice.text);
  text.id = `home-${choice.key}-text`;
  link.setAttribute('aria-labelledby', title.id);
  link.setAttribute('aria-describedby', text.id);
  link.append(logo, title, text);
  return link;
}

/** Logo del magazzino: scaffale con prese di set diversi. Le classi `logo-hold` si animano al passaggio del mouse. */
const REGISTRY_LOGO = `
  <svg viewBox="0 0 200 160" focusable="false">
    <g class="logo-line">
      <path d="M28 14v134M172 14v134M28 76h144M28 134h144"/>
      <path d="M20 148h16M164 148h16"/>
    </g>
    <path class="logo-hold" fill="#e6a25c" d="M42 74c-3-16 4-32 19-33 16-1 25 15 22 33z"/>
    <path class="logo-hold" fill="#6fb7d6" d="M93 74c-2-11 3-21 13-22 11 0 17 10 15 22z"/>
    <path class="logo-hold" fill="#d86b8f" d="M130 74c-4-21 3-41 15-41 13 0 18 21 14 41z"/>
    <path class="logo-hold" fill="#8dd19f" d="M41 132c-1-12 7-21 17-20 10 0 16 9 15 20z"/>
    <path class="logo-hold" fill="#f2cf63" d="M82 132c-5-19 6-37 23-37 18 0 27 19 22 37z"/>
    <path class="logo-hold" fill="#e6a25c" d="M136 132c-1-9 4-17 12-17s13 8 12 17z"/>
    <g class="logo-bolt">
      <circle cx="62" cy="60" r="3.4"/><circle cx="107" cy="65" r="2.6"/><circle cx="145" cy="54" r="3"/>
      <circle cx="57" cy="123" r="2.6"/><circle cx="105" cy="115" r="3.6"/><circle cx="148" cy="125" r="2.2"/>
    </g>
  </svg>`;

/** Logo della tracciatura: parete inclinata con la linea della via fra le prese, fino alla catena. */
const TRACING_LOGO = `
  <svg viewBox="0 0 200 160" focusable="false">
    <g class="logo-line">
      <path d="M44 148 62 14h112l-18 134z"/>
      <path class="logo-panel" d="M53 81h112M118 14l-18 134"/>
    </g>
    <path class="logo-route" pathLength="100" d="M78 132 122 108 84 84 134 62 112 32"/>
    <path class="logo-hold" fill="#8dd19f" d="M66 137c-2-9 4-16 12-16s14 7 12 16z"/>
    <path class="logo-hold" fill="#6fb7d6" d="M110 114c-3-10 4-18 13-17 9 0 14 8 12 17z"/>
    <path class="logo-hold" fill="#e6a25c" d="M71 91c-3-11 4-20 14-20s16 9 13 20z"/>
    <path class="logo-hold" fill="#d86b8f" d="M122 68c-2-9 4-17 12-17 9 0 14 8 12 17z"/>
    <g class="logo-chain"><circle cx="112" cy="28" r="7"/><circle cx="112" cy="28" r="2.4"/></g>
  </svg>`;
