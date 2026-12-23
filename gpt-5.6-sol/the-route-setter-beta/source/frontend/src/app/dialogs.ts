import { MAX_CHAIN_NUMBER_LENGTH, validateZonePhoto } from '../api/routeApi';
import { button, el } from './dom';

/** Scelta proposta da un dialogo di conferma. */
export interface DialogChoice {
  readonly key: string;
  readonly label: string;
  readonly variant?: 'primary' | 'secondary' | 'danger';
}

/** Contenuto di un dialogo a scelta multipla. */
export interface ChoiceDialogOptions {
  readonly title: string;
  readonly message: string;
  /** Elenco puntato facoltativo (ad esempio prese o vie coinvolte). */
  readonly details?: readonly string[];
  readonly choices: readonly DialogChoice[];
}

/** Valori raccolti dal modulo di zona o via. */
export interface NameDescriptionValues {
  readonly name: string;
  readonly description: string;
  readonly photo: File | null;
  /** Numero della catena; stringa vuota se il campo non e previsto o non e compilato. */
  readonly chainNumber: string;
}

/** Configurazione del modulo nome/descrizione, con foto facoltativa. */
export interface NameDescriptionDialogOptions {
  readonly title: string;
  readonly submitLabel: string;
  readonly initial?: { readonly name: string; readonly description: string };
  /** Se presente, mostra il campo "Numero catena" con il valore iniziale (dati di una via). */
  readonly chainNumber?: { readonly initial: string };
  /** Se presente, mostra il campo foto con l'eventuale anteprima corrente. */
  readonly photo?: { readonly currentUrl: string | null };
  /** Esegue il salvataggio; restituisce un messaggio d'errore da mostrare, oppure null per chiudere. */
  onSubmit(values: NameDescriptionValues): Promise<string | null>;
}

const openDialogs = new Set<() => void>();

/** Chiude tutti i dialoghi aperti, ad esempio quando cambia la vista. */
export function closeAllDialogs(): void {
  for (const close of [...openDialogs]) close();
}

/**
 * Crea un dialogo modale nel body, rimosso alla chiusura insieme ai suoi listener;
 * chiuso anche da Escape e al cambio di vista.
 */
export function createDialog(title: string, onClosed: () => void): { dialog: HTMLDialogElement; body: HTMLElement; close: () => void } {
  const dialog = el('dialog', { className: 'app-dialog registry-dialog', attrs: { 'aria-label': title } });
  const body = el('div', { className: 'app-dialog-body' });
  dialog.append(el('h2', { text: title }), body);
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    openDialogs.delete(close);
    if (dialog.open) dialog.close();
    dialog.remove();
    onClosed();
  };
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  openDialogs.add(close);
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, body, close };
}

/** Mostra un dialogo con piu scelte; risolve con la chiave scelta o null se annullato. */
export function choiceDialog(options: ChoiceDialogOptions): Promise<string | null> {
  return new Promise((resolve) => {
    let result: string | null = null;
    const { body, close } = createDialog(options.title, () => resolve(result));
    body.append(el('p', { text: options.message }));
    if (options.details?.length) {
      body.append(el('ul', { className: 'dialog-details' }, options.details.map((detail) => el('li', { text: detail }))));
    }
    const actions = el('div', { className: 'dialog-actions' });
    for (const choice of options.choices) {
      actions.append(button(choice.label, () => { result = choice.key; close(); }, {
        variant: choice.variant ?? 'secondary', dataset: { dialogChoice: choice.key },
      }));
    }
    body.append(actions);
    actions.querySelector('button')?.focus();
  });
}

/** Dialogo di conferma a due scelte; risolve con true solo sulla conferma esplicita. */
export async function confirmDialog(options: {
  readonly title: string;
  readonly message: string;
  readonly details?: readonly string[];
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  readonly danger?: boolean;
}): Promise<boolean> {
  const choice = await choiceDialog({
    title: options.title,
    message: options.message,
    details: options.details,
    choices: [
      { key: 'cancel', label: options.cancelLabel ?? 'Annulla', variant: 'secondary' },
      { key: 'confirm', label: options.confirmLabel, variant: options.danger ? 'danger' : 'primary' },
    ],
  });
  return choice === 'confirm';
}

/** Modulo per nome, descrizione e foto facoltativa; risolve con true se salvato. */
export function nameDescriptionDialog(options: NameDescriptionDialogOptions): Promise<boolean> {
  return new Promise((resolve) => {
    let saved = false;
    let previewUrl: string | null = null;
    const revokePreview = (): void => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    };
    const { body, close } = createDialog(options.title, () => { revokePreview(); resolve(saved); });
    const form = el('form', { className: 'app-form', attrs: { novalidate: '' } });
    const name = el('input', { attrs: { type: 'text', name: 'name', maxlength: '80', required: '', autocomplete: 'off' } });
    name.value = options.initial?.name ?? '';
    const description = el('textarea', { attrs: { name: 'description', maxlength: '2000', rows: '3' } });
    description.value = options.initial?.description ?? '';
    const error = el('p', { className: 'form-error', attrs: { 'aria-live': 'assertive' }, dataset: { formError: '' } });
    form.append(el('label', {}, ['Nome', name]));
    let chainInput: HTMLInputElement | null = null;
    if (options.chainNumber) {
      chainInput = el('input', {
        attrs: { type: 'text', name: 'chainNumber', maxlength: String(MAX_CHAIN_NUMBER_LENGTH), autocomplete: 'off' },
      });
      chainInput.value = options.chainNumber.initial;
      form.append(el('label', {}, ['Numero catena', chainInput]));
    }
    form.append(el('label', {}, ['Descrizione', description]));

    let photoInput: HTMLInputElement | null = null;
    if (options.photo) {
      photoInput = el('input', { attrs: { type: 'file', name: 'photo', accept: 'image/jpeg,image/png,image/webp' } });
      const preview = el('div', { className: 'photo-preview', dataset: { photoPreview: '' } });
      if (options.photo.currentUrl) {
        const current = el('img', { attrs: { alt: 'Foto attuale della zona' } });
        current.src = options.photo.currentUrl;
        preview.append(current);
      } else {
        preview.append(el('span', { text: 'Nessuna foto' }));
      }
      const input = photoInput;
      input.addEventListener('change', () => {
        error.textContent = '';
        revokePreview();
        const file = input.files?.[0];
        if (!file) return;
        const problem = validateZonePhoto(file);
        if (problem) {
          error.textContent = problem;
          input.value = '';
          return;
        }
        previewUrl = URL.createObjectURL(file);
        const image = el('img', { attrs: { alt: 'Anteprima della foto scelta' } });
        image.src = previewUrl;
        preview.replaceChildren(image);
      });
      form.append(el('label', {}, ['Foto (JPEG, PNG o WebP, massimo 10 MB)', input]), preview);
    }

    const submit = el('button', { text: options.submitLabel, attrs: { type: 'submit' } });
    const cancel = button('Annulla', () => close(), { variant: 'secondary' });
    form.append(error, el('div', { className: 'dialog-actions' }, [cancel, submit]));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void (async () => {
        const values: NameDescriptionValues = {
          name: name.value.trim(),
          description: description.value.trim(),
          photo: photoInput?.files?.[0] ?? null,
          chainNumber: chainInput?.value.trim() ?? '',
        };
        if (!values.name) {
          error.textContent = 'Il nome e obbligatorio.';
          name.focus();
          return;
        }
        if (values.photo) {
          const problem = validateZonePhoto(values.photo);
          if (problem) {
            error.textContent = problem;
            return;
          }
        }
        submit.disabled = true;
        error.textContent = '';
        try {
          const failure = await options.onSubmit(values);
          if (failure) {
            error.textContent = failure;
            return;
          }
          saved = true;
          close();
        } finally {
          submit.disabled = false;
        }
      })();
    });
    body.append(form);
    name.focus();
  });
}
