import { createColorSwatch, createElement, holdCountLabel } from '../app/dom';
import type { ViewContext } from '../app/router';
import { ViewErrors } from '../app/viewErrors';
import { fetchHoldSets, type HoldSet } from '../api/holdSetApi';
import { createPageShell, showFlash, showNotice } from './pageShell';

/** Monta la scelta del set da usare in tracciatura; i set senza prese sono visibili ma non selezionabili. */
export function mountTracingSetPicker(root: HTMLElement, context: ViewContext): () => void {
  const errors = new ViewErrors();
  let disposed = false;
  const shell = createPageShell(root, {
    view: 'tracing-picker',
    eyebrow: 'Tracciatura',
    title: 'Scegli il set di prese',
    crumbs: [{ label: 'Home', href: '#/' }, { label: 'Tracciatura' }],
    lead: 'Nello spazio di lavoro il catalogo mostrerà solo le prese del set scelto.',
  });
  showFlash(shell.notice, context.notice);

  const manage = createElement('a', 'button-link secondary', 'Gestisci set');
  manage.href = '#/anagrafica';
  shell.actions.append(manage);

  const list = createElement('div', 'set-list set-list--picker');
  list.dataset.tracingSetList = '';
  list.setAttribute('aria-busy', 'true');
  list.append(createElement('p', 'empty-state', 'Caricamento set...'));
  shell.content.append(list);

  /** Crea la scheda di scelta di un set. */
  const choice = (set: HoldSet): HTMLElement => {
    const card = createElement('article', 'set-card set-card--choice');
    card.dataset.setId = set.id;
    card.style.setProperty('--set-color', set.color);
    const button = createElement('button', 'set-choice');
    button.type = 'button';
    button.dataset.chooseSet = '';
    const label = createElement('span', 'set-choice-label');
    label.append(Object.assign(createElement('span', 'set-choice-title', set.name), { title: set.name }));
    if (set.description) {
      const description = createElement('span', 'set-choice-description', set.description);
      description.title = set.description;
      label.append(description);
    }
    label.append(createElement('span', 'set-card-meta', `${holdCountLabel(set.holdCount)} · ${set.color.toUpperCase()}`));
    const arrow = createElement('span', 'home-choice-arrow', '→');
    arrow.setAttribute('aria-hidden', 'true');
    button.append(createColorSwatch(set.color, 'large'), label, arrow);
    card.append(button);
    if (set.holdCount === 0) {
      button.disabled = true;
      const note = createElement('p', 'set-choice-note');
      note.id = `set-note-${set.id}`;
      note.append(document.createTextNode('Nessuna presa nel set: '));
      const link = createElement('a', undefined, 'caricale dall’anagrafica');
      link.href = `#/anagrafica/${set.id}`;
      note.append(link, document.createTextNode('.'));
      button.setAttribute('aria-describedby', note.id);
      card.append(note);
    } else {
      button.addEventListener('click', () => context.navigate({ kind: 'workspace', setId: set.id }));
    }
    return card;
  };

  void (async () => {
    try {
      const sets = await fetchHoldSets();
      if (disposed) return;
      list.replaceChildren();
      if (sets.length === 0) {
        const empty = createElement('div', 'empty-state empty-state--card');
        empty.dataset.emptyState = '';
        const link = createElement('a', 'button-link', 'Vai all’anagrafica');
        link.href = '#/anagrafica';
        empty.append(
          createElement('p', 'empty-state-title', 'Nessun set disponibile.'),
          createElement('p', undefined, 'Crea un set e carica le sue prese prima di iniziare a tracciare.'),
          link,
        );
        list.append(empty);
        return;
      }
      sets.forEach((set) => list.append(choice(set)));
    } catch (error) {
      if (disposed) return;
      list.replaceChildren(createElement('p', 'empty-state', 'Elenco non disponibile: riprova più tardi.'));
      showNotice(shell.notice, errors.message(error, 'TracingSetPicker', 'Impossibile caricare i set di prese.'), 'error');
    } finally {
      list.setAttribute('aria-busy', 'false');
    }
  })();

  return () => {
    disposed = true;
    errors.dispose();
  };
}
