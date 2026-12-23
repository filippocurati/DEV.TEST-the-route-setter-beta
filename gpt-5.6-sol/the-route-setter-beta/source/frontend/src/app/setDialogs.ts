/**
 * Dialog nativi dell'anagrafica dei set di prese e della tracciatura: conferma (anche come avviso) e form del set.
 * I dialog dell'anagrafica vie e dell'editor sono in `dialogs.ts`.
 */
import {
  HOLD_SET_DESCRIPTION_MAX_LENGTH, HOLD_SET_NAME_MAX_LENGTH, normalizeHoldSetInput, type HoldSetInput,
} from '../api/holdSetApi';
import { toAppError } from '../errors/AppError';
import { requiredElement } from './dom';

/** Opzioni della richiesta di conferma dei set di prese. */
export interface ConfirmOptions {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  /** Testo del pulsante di annullamento (predefinito "Annulla"). */
  readonly cancelLabel?: string;
  /** Evidenzia l'azione come distruttiva. */
  readonly danger?: boolean;
  /** Mostra il dialog come avviso (icona e bordo di attenzione), senza bloccare la scelta. */
  readonly warning?: boolean;
}

/** Mostra un dialog nativo di conferma e risolve true solo se l'utente conferma esplicitamente. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  const dialog = document.createElement('dialog');
  dialog.className = 'app-dialog';
  dialog.dataset.confirmDialog = '';
  dialog.setAttribute('aria-labelledby', 'confirm-title');
  dialog.setAttribute('aria-describedby', 'confirm-message');
  // Markup statico: titolo e messaggio entrano solo come testo.
  dialog.innerHTML = `
    <form method="dialog" class="app-dialog-body">
      <h2 id="confirm-title" data-confirm-title></h2>
      <p id="confirm-message" class="app-dialog-message" data-confirm-message></p>
      <div class="dialog-actions">
        <button type="submit" value="cancel" class="secondary" data-confirm-cancel>Annulla</button>
        <button type="submit" value="confirm" data-confirm-accept></button>
      </div>
    </form>
  `;
  requiredElement<HTMLElement>(dialog, '[data-confirm-title]').textContent = options.title;
  requiredElement<HTMLElement>(dialog, '[data-confirm-message]').textContent = options.message;
  const accept = requiredElement<HTMLButtonElement>(dialog, '[data-confirm-accept]');
  accept.textContent = options.confirmLabel;
  if (options.cancelLabel) requiredElement<HTMLElement>(dialog, '[data-confirm-cancel]').textContent = options.cancelLabel;
  if (options.danger) accept.classList.add('danger');
  if (options.warning) dialog.classList.add('app-dialog--warning');
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'confirm');
      dialog.remove();
    }, { once: true });
    dialog.showModal();
    requiredElement<HTMLButtonElement>(dialog, '[data-confirm-cancel]').focus();
  });
}

/** Opzioni del dialog di creazione o modifica di un set. */
export interface SetFormOptions {
  readonly title: string;
  readonly submitLabel: string;
  readonly initial?: HoldSetInput;
  /** Nota informativa sotto i campi (es. effetto del cambio colore). */
  readonly hint?: string;
  /** Salva i dati validati; un errore viene mostrato nel dialog, che resta aperto. */
  submit(input: HoldSetInput): Promise<void>;
}

/** Colore proposto per un nuovo set. */
export const DEFAULT_SET_COLOR = '#E6A25C';

/** Mostra il form del set in un dialog nativo; risolve true se il salvataggio e riuscito. */
export function setFormDialog(options: SetFormOptions): Promise<boolean> {
  const dialog = document.createElement('dialog');
  dialog.className = 'app-dialog';
  dialog.dataset.setFormDialog = '';
  dialog.setAttribute('aria-labelledby', 'set-form-title');
  // Markup statico: i valori iniziali vengono assegnati come proprieta dei campi.
  dialog.innerHTML = `
    <form class="app-dialog-body set-form" novalidate data-set-form>
      <h2 id="set-form-title" data-set-form-title></h2>
      <label class="field">
        <span>Nome <span class="field-required" aria-hidden="true">*</span></span>
        <input type="text" name="name" required maxlength="${HOLD_SET_NAME_MAX_LENGTH}" autocomplete="off" placeholder="Es. Gialli boulder" data-set-name>
      </label>
      <label class="field">
        <span>Descrizione <span class="field-optional">facoltativa</span></span>
        <textarea name="description" rows="3" maxlength="${HOLD_SET_DESCRIPTION_MAX_LENGTH}" placeholder="Prese, uso, settore della palestra..." data-set-description></textarea>
        <span class="field-counter" aria-live="polite" data-set-description-counter></span>
      </label>
      <label class="field field--color">
        <span>Colore del set</span>
        <span class="color-input">
          <input type="color" name="color" data-set-color>
          <output data-set-color-value></output>
        </span>
      </label>
      <p class="field-hint" data-set-form-hint></p>
      <p class="form-error" role="alert" data-set-form-error></p>
      <div class="dialog-actions">
        <button type="button" class="secondary" data-set-form-cancel>Annulla</button>
        <button type="submit" data-set-form-submit></button>
      </div>
    </form>
  `;
  const form = requiredElement<HTMLFormElement>(dialog, '[data-set-form]');
  const name = requiredElement<HTMLInputElement>(dialog, '[data-set-name]');
  const description = requiredElement<HTMLTextAreaElement>(dialog, '[data-set-description]');
  const counter = requiredElement<HTMLElement>(dialog, '[data-set-description-counter]');
  const color = requiredElement<HTMLInputElement>(dialog, '[data-set-color]');
  const colorValue = requiredElement<HTMLOutputElement>(dialog, '[data-set-color-value]');
  const error = requiredElement<HTMLElement>(dialog, '[data-set-form-error]');
  const submit = requiredElement<HTMLButtonElement>(dialog, '[data-set-form-submit]');
  const cancel = requiredElement<HTMLButtonElement>(dialog, '[data-set-form-cancel]');
  const hint = requiredElement<HTMLElement>(dialog, '[data-set-form-hint]');
  requiredElement<HTMLElement>(dialog, '[data-set-form-title]').textContent = options.title;
  submit.textContent = options.submitLabel;
  name.value = options.initial?.name ?? '';
  description.value = options.initial?.description ?? '';
  color.value = (options.initial?.color ?? DEFAULT_SET_COLOR).toLowerCase();
  colorValue.textContent = color.value.toUpperCase();
  hint.textContent = options.hint
    ?? 'Il colore è indicativo: le prese mantengono il proprio colore e la loro conformità resta a tua cura.';
  /** Aggiorna il contatore dei caratteri della descrizione. */
  const updateCounter = (): void => {
    counter.textContent = `${description.value.length}/${HOLD_SET_DESCRIPTION_MAX_LENGTH}`;
  };
  updateCounter();
  description.addEventListener('input', updateCounter);
  color.addEventListener('input', () => { colorValue.textContent = color.value.toUpperCase(); });
  document.body.append(dialog);

  return new Promise((resolve) => {
    let saved = false;
    let busy = false;
    cancel.addEventListener('click', () => { if (!busy) dialog.close(); });
    dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
    dialog.addEventListener('close', () => {
      resolve(saved);
      dialog.remove();
    }, { once: true });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy) return;
      const normalized = normalizeHoldSetInput({ name: name.value, description: description.value, color: color.value });
      name.removeAttribute('aria-invalid');
      description.removeAttribute('aria-invalid');
      if ('error' in normalized) {
        error.textContent = normalized.error;
        const field = normalized.field === 'name' ? name : normalized.field === 'description' ? description : color;
        field.setAttribute('aria-invalid', 'true');
        field.focus();
        return;
      }
      busy = true;
      submit.disabled = true;
      cancel.disabled = true;
      error.textContent = 'Salvataggio...';
      try {
        await options.submit(normalized.value);
        saved = true;
        dialog.close();
      } catch (failure) {
        error.textContent = toAppError(failure, 'Impossibile salvare il set di prese.').publicMessage;
      } finally {
        busy = false;
        submit.disabled = false;
        cancel.disabled = false;
      }
    });
    dialog.showModal();
    name.focus();
  });
}
