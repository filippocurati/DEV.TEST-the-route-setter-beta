import { el } from '../app/dom';
import type { AppView, ViewContext } from '../app/view';
import { createRegistryPage, link } from './registryPage';

/** Pagina iniziale: scelta fra tracciare una nuova via e consultare l'anagrafica. */
export function mountHomeView(container: HTMLElement, context: ViewContext): AppView {
  const page = createRegistryPage(container, { view: 'home', title: 'Cosa vuoi fare?' });
  page.subtitle.hidden = false;
  page.subtitle.textContent = 'Traccia una nuova via sulla parete 3D oppure riapri una via dall\'anagrafica della palestra.';
  const choices = el('div', { className: 'home-choices' }, [
    homeChoice('Nuova via', 'Scegli la zona, dai un nome alla via e inizia a posizionare le prese.',
      link('Traccia una nuova via', { view: 'new-route', zoneId: null }, 'button-link')),
    homeChoice('Anagrafica vie', 'Consulta zone e vie, riapri una via, gestisci revisioni e stati.',
      link('Apri l\'anagrafica', { view: 'zones' }, 'button-link secondary')),
  ]);
  page.content.append(choices);
  const flash = context.takeFlash();
  if (flash) page.show(flash);
  return {
    dispose: () => undefined,
    notify: (message) => page.show(message, 'error'),
  };
}

/** Scheda di scelta della pagina iniziale. */
function homeChoice(title: string, description: string, action: HTMLElement): HTMLElement {
  return el('article', { className: 'home-choice' }, [
    el('h2', { text: title }),
    el('p', { text: description }),
    action,
  ]);
}
