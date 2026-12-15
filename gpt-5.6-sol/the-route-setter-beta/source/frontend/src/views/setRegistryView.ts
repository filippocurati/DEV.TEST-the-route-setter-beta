import { createColorSwatch, createElement, formatSetDate, holdCountLabel } from '../app/dom';
import type { ViewContext } from '../app/router';
import { ViewErrors } from '../app/viewErrors';
import { fetchHoldSets, type HoldSet } from '../api/holdSetApi';
import { createPageShell, showFlash, showNotice } from './pageShell';
import { createSetFlow, deleteSetFlow, editSetFlow } from './setActions';

/** Monta l'anagrafica: elenco dei set con creazione, modifica ed eliminazione. */
export function mountSetRegistryView(root: HTMLElement, context: ViewContext): () => void {
  const errors = new ViewErrors();
  let disposed = false;
  let busy = false;
  const shell = createPageShell(root, {
    view: 'registry',
    eyebrow: 'Anagrafica',
    title: 'Set prese',
    crumbs: [{ label: 'Home', href: '#/' }, { label: 'Anagrafica set prese' }],
    lead: 'Ogni set raggruppa prese dello stesso colore. Apri un set per caricare i modelli GLB.',
  });
  showFlash(shell.notice, context.notice);

  const create = createElement('button', 'button-primary', 'Nuovo set');
  create.type = 'button';
  create.dataset.createSet = '';
  shell.actions.append(create);

  const list = createElement('div', 'set-list');
  list.dataset.setList = '';
  list.setAttribute('aria-busy', 'true');
  list.append(createElement('p', 'empty-state', 'Caricamento set...'));
  shell.content.append(list);

  /** Blocca i comandi durante un'operazione per evitare richieste concorrenti. */
  const setBusy = (value: boolean): void => {
    busy = value;
    shell.page.querySelectorAll<HTMLButtonElement>('button[data-create-set], button[data-edit-set], button[data-delete-set]')
      .forEach((button) => { button.disabled = value; });
  };

  /** Ricarica l'elenco dal backend e lo ridisegna. */
  const reload = async (): Promise<void> => {
    try {
      const sets = await fetchHoldSets();
      if (disposed) return;
      render(sets);
    } catch (error) {
      if (disposed) return;
      list.replaceChildren(createElement('p', 'empty-state', 'Elenco non disponibile: riprova più tardi.'));
      showNotice(shell.notice, errors.message(error, 'HoldSetRegistry', 'Impossibile caricare i set di prese.'), 'error');
    } finally {
      list.setAttribute('aria-busy', 'false');
    }
  };

  /** Disegna le card dei set o lo stato vuoto. */
  const render = (sets: readonly HoldSet[]): void => {
    list.replaceChildren();
    if (sets.length === 0) {
      const empty = createElement('div', 'empty-state empty-state--card');
      empty.dataset.emptyState = '';
      empty.append(
        createElement('p', 'empty-state-title', 'Nessun set: creane uno.'),
        createElement('p', undefined, 'Un set raccoglie le prese di uno stesso colore da usare in tracciatura.'),
      );
      list.append(empty);
      return;
    }
    sets.forEach((set) => list.append(setCard(set)));
  };

  /** Crea la card di un set con i relativi comandi. */
  const setCard = (set: HoldSet): HTMLElement => {
    const card = createElement('article', 'set-card');
    card.dataset.setId = set.id;
    card.style.setProperty('--set-color', set.color);
    const header = createElement('div', 'set-card-header');
    header.append(createColorSwatch(set.color, 'large'));
    const titleBox = createElement('div', 'set-card-title');
    const title = createElement('h2');
    const link = createElement('a', undefined, set.description);
    link.href = `#/anagrafica/${set.id}`;
    link.dataset.openSet = '';
    title.append(link);
    const meta = createElement('p', 'set-card-meta');
    const count = createElement('span', 'set-card-count', holdCountLabel(set.holdCount));
    count.dataset.setHoldCount = String(set.holdCount);
    meta.append(count, createElement('span', 'set-card-color', set.color.toUpperCase()));
    const created = formatSetDate(set.createdAt);
    if (created) meta.append(createElement('span', undefined, `Creato il ${created}`));
    titleBox.append(title, meta);
    header.append(titleBox);

    const actions = createElement('div', 'set-card-actions');
    const open = createElement('a', 'button-link', 'Apri');
    open.href = `#/anagrafica/${set.id}`;
    open.setAttribute('aria-label', `Apri il set ${set.description}`);
    const edit = createElement('button', 'secondary', 'Modifica');
    edit.type = 'button';
    edit.dataset.editSet = '';
    edit.setAttribute('aria-label', `Modifica il set ${set.description}`);
    const remove = createElement('button', 'danger', 'Elimina');
    remove.type = 'button';
    remove.dataset.deleteSet = '';
    remove.setAttribute('aria-label', `Elimina il set ${set.description}`);
    actions.append(open, edit, remove);
    card.append(header, actions);

    edit.addEventListener('click', () => void runExclusive(async () => {
      const outcome = await editSetFlow(set, (message) => showNotice(shell.notice, message));
      if (!outcome) return;
      showNotice(shell.notice, outcome.message, outcome.regeneration?.failed.length ? 'error' : 'success');
      await reload();
    }, 'Impossibile aggiornare il set di prese.'));
    remove.addEventListener('click', () => void runExclusive(async () => {
      if (!await deleteSetFlow(set)) return;
      showNotice(shell.notice, `Set "${set.description}" eliminato.`, 'success');
      await reload();
    }, 'Impossibile eliminare il set di prese.'));
    return card;
  };

  /** Esegue un'operazione alla volta mostrando un messaggio sicuro in caso di errore. */
  const runExclusive = async (operation: () => Promise<void>, fallback: string): Promise<void> => {
    if (busy || disposed) return;
    setBusy(true);
    try {
      await operation();
    } catch (error) {
      if (!disposed) showNotice(shell.notice, errors.message(error, 'HoldSetRegistry', fallback), 'error');
    } finally {
      if (!disposed) setBusy(false);
    }
  };

  create.addEventListener('click', () => void runExclusive(async () => {
    const created = await createSetFlow();
    if (!created) return;
    context.navigate({ kind: 'set-detail', setId: created.id });
  }, 'Impossibile creare il set di prese.'));

  void reload();
  return () => {
    disposed = true;
    errors.dispose();
  };
}
