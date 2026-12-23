import type { Group } from 'three';
import { confirmDialog } from '../app/setDialogs';
import { createColorSwatch, requiredElement } from '../app/dom';
import { holdDisplayName, type HoldManifest } from '../api/holdApi';
import {
  fetchHoldOptions, HOLD_NAME_MAX_LENGTH, isKnownOption, normalizeHoldUpdateInput, updateHold, uploadHold,
  type HoldOption, type HoldOptions, type HoldSet,
} from '../api/holdSetApi';
import { toAppError } from '../errors/AppError';
import { isHoldColorInLine } from '../holds/colorSimilarity';
import { checkGlbFile, holdNameFromFile } from '../holds/glbFile';
import { detectHoldColor } from '../holds/holdColorDetection';
import { formatMillimeters, measureHold, type HoldDimensions } from '../holds/holdMeasurements';
import { disposeObject3D } from '../holds/holdResources';
import { HoldThumbnailRenderer, parseHoldGlb } from '../holds/holdThumbnail';

/** Riempie una select con l'opzione vuota iniziale e le voci dell'elenco, selezionando il codice noto. */
export function fillOptionSelect(select: HTMLSelectElement, options: readonly HoldOption[], selected: string | null | undefined): void {
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Scegli…';
  select.replaceChildren(placeholder, ...options.map((option) => {
    const element = document.createElement('option');
    element.value = option.code;
    element.textContent = option.label;
    return element;
  }));
  // Un codice sconosciuto non e selezionabile: l'utente deve sceglierne uno valido.
  select.value = isKnownOption(options, selected) ? selected : '';
}

/** Esito della messa a confronto tra colore rilevato e colore del set. */
export type ColorMatch = 'in-line' | 'different' | 'unknown';

/** Classifica il colore rilevato rispetto al colore del set. */
export function classifyHoldColor(detected: string | null, setColor: string): ColorMatch {
  if (!detected) return 'unknown';
  return isHoldColorInLine(detected, setColor) ? 'in-line' : 'different';
}

/** Messaggio dell'avviso non bloccante per un colore non in linea. */
export function colorMismatchMessage(detected: string, setColor: string): string {
  return `Il colore rilevato della presa (${detected.toUpperCase()}) si discosta dal colore del set (${setColor.toUpperCase()}). Vuoi aggiungerla comunque?`;
}

/** Opzioni del dialog di aggiunta prese. */
export interface AddHoldDialogOptions {
  readonly set: HoldSet;
  /** Notifica ogni presa caricata con successo. */
  onAdded(hold: HoldManifest): void;
}

/** Modello analizzato nel browser e pronto per il caricamento. */
interface AnalyzedHold {
  readonly file: File;
  readonly preview: Blob | null;
  readonly color: string | null;
  readonly dimensions: HoldDimensions | null;
}

/**
 * Dialog "Aggiungi presa": scelta di un GLB (file o trascinamento), analisi nel browser (anteprima,
 * colore rilevato, misure), dati anagrafici obbligatori e avviso non bloccante se il colore si
 * discosta dal set. Un solo renderer WebGL per tutta la vita del dialog. Risolve con il numero di
 * prese aggiunte.
 */
export function addHoldDialog(options: AddHoldDialogOptions): Promise<number> {
  const { set } = options;
  const dialog = document.createElement('dialog');
  dialog.className = 'app-dialog app-dialog--wide add-hold-dialog';
  dialog.dataset.addHoldDialog = '';
  dialog.style.setProperty('--set-color', set.color);
  dialog.setAttribute('aria-labelledby', 'add-hold-title');
  // Markup statico: nomi di set e file entrano solo come testo.
  dialog.innerHTML = `
    <form class="app-dialog-body" novalidate data-add-hold-form>
      <header class="add-hold-header">
        <div>
          <h2 id="add-hold-title">Aggiungi presa</h2>
          <p class="add-hold-set" data-add-hold-set></p>
        </div>
        <span class="add-hold-counter" data-add-hold-count hidden></span>
      </header>
      <div class="add-hold-grid">
        <div class="add-hold-media">
          <label class="add-hold-drop" data-add-hold-dropzone>
            <input type="file" accept=".glb,model/gltf-binary" class="visually-hidden" data-add-hold-file>
            <img alt="" hidden data-add-hold-preview>
            <span class="add-hold-drop-text" data-add-hold-drop-text>
              <span class="add-hold-drop-icon" aria-hidden="true"></span>
              <strong>Trascina qui il file .glb</strong>
              <span>oppure <u>sceglilo dal computer</u> · massimo 50 MB</span>
            </span>
          </label>
          <p class="add-hold-file" data-add-hold-file-name></p>
          <div class="color-check" data-add-hold-color data-match="empty">
            <div class="color-check-pair">
              <span class="color-chip"><span class="color-chip-swatch" data-add-hold-detected-swatch></span><span><small>Presa</small><b data-add-hold-detected-color>—</b></span></span>
              <span class="color-check-vs" aria-hidden="true">vs</span>
              <span class="color-chip"><span class="color-chip-swatch" data-add-hold-set-swatch></span><span><small>Set</small><b data-add-hold-set-color></b></span></span>
            </div>
            <p class="color-check-verdict" data-add-hold-color-verdict>Scegli un modello per confrontare il colore.</p>
          </div>
        </div>
        <div class="add-hold-fields">
          <label class="field">
            <span>Nome <span class="field-required" aria-hidden="true">*</span></span>
            <input type="text" name="name" maxlength="${HOLD_NAME_MAX_LENGTH}" autocomplete="off" placeholder="Precompilato dal nome del file" data-add-hold-name>
          </label>
          <label class="field">
            <span>Tipologia <span class="field-required" aria-hidden="true">*</span></span>
            <select name="type" required disabled data-add-hold-type><option value="">Caricamento…</option></select>
          </label>
          <label class="field">
            <span>Ancoraggio <span class="field-required" aria-hidden="true">*</span></span>
            <select name="anchoring" required disabled data-add-hold-anchoring><option value="">Caricamento…</option></select>
          </label>
          <p class="add-hold-size" data-add-hold-size hidden></p>
          <p class="field-hint">La conformità delle prese al set resta a tua cura: il controllo del colore è solo indicativo.</p>
        </div>
      </div>
      <p class="form-status" role="status" data-add-hold-status></p>
      <p class="form-error" role="alert" data-add-hold-error></p>
      <div class="dialog-actions">
        <button type="button" class="secondary" data-add-hold-cancel>Chiudi</button>
        <button type="button" class="secondary" data-add-hold-continue>Aggiungi e continua</button>
        <button type="submit" class="button-success" data-add-hold-submit>Aggiungi presa</button>
      </div>
    </form>
  `;
  const form = requiredElement<HTMLFormElement>(dialog, '[data-add-hold-form]');
  const fileInput = requiredElement<HTMLInputElement>(dialog, '[data-add-hold-file]');
  const dropzone = requiredElement<HTMLElement>(dialog, '[data-add-hold-dropzone]');
  const previewImage = requiredElement<HTMLImageElement>(dialog, '[data-add-hold-preview]');
  const dropText = requiredElement<HTMLElement>(dialog, '[data-add-hold-drop-text]');
  const fileName = requiredElement<HTMLElement>(dialog, '[data-add-hold-file-name]');
  const colorBox = requiredElement<HTMLElement>(dialog, '[data-add-hold-color]');
  const detectedSwatch = requiredElement<HTMLElement>(dialog, '[data-add-hold-detected-swatch]');
  const detectedText = requiredElement<HTMLElement>(dialog, '[data-add-hold-detected-color]');
  const verdict = requiredElement<HTMLElement>(dialog, '[data-add-hold-color-verdict]');
  const nameInput = requiredElement<HTMLInputElement>(dialog, '[data-add-hold-name]');
  const typeSelect = requiredElement<HTMLSelectElement>(dialog, '[data-add-hold-type]');
  const anchoringSelect = requiredElement<HTMLSelectElement>(dialog, '[data-add-hold-anchoring]');
  const sizeText = requiredElement<HTMLElement>(dialog, '[data-add-hold-size]');
  const status = requiredElement<HTMLElement>(dialog, '[data-add-hold-status]');
  const error = requiredElement<HTMLElement>(dialog, '[data-add-hold-error]');
  const counter = requiredElement<HTMLElement>(dialog, '[data-add-hold-count]');
  const cancel = requiredElement<HTMLButtonElement>(dialog, '[data-add-hold-cancel]');
  const addAndContinue = requiredElement<HTMLButtonElement>(dialog, '[data-add-hold-continue]');
  const submit = requiredElement<HTMLButtonElement>(dialog, '[data-add-hold-submit]');

  const setLine = requiredElement<HTMLElement>(dialog, '[data-add-hold-set]');
  setLine.append(createColorSwatch(set.color), document.createTextNode(` Set «${set.name}»`));
  requiredElement<HTMLElement>(dialog, '[data-add-hold-set-swatch]').style.background = set.color;
  requiredElement<HTMLElement>(dialog, '[data-add-hold-set-color]').textContent = set.color.toUpperCase();

  const renderer = new HoldThumbnailRenderer();
  let analyzed: AnalyzedHold | null = null;
  let analyzing = false;
  let analysisGeneration = 0;
  let previewUrl: string | null = null;
  let autoName = '';
  let busy = false;
  let closed = false;
  let added = 0;
  let holdOptions: HoldOptions | null = null;

  /** Abilita i comandi coerentemente con lo stato del dialog. */
  const updateControls = (): void => {
    const ready = !busy && !analyzing && analyzed !== null && holdOptions !== null;
    submit.disabled = !ready;
    addAndContinue.disabled = !ready;
    cancel.disabled = busy;
    fileInput.disabled = busy;
    dropzone.dataset.disabled = String(busy);
    typeSelect.disabled = busy || holdOptions === null;
    anchoringSelect.disabled = busy || holdOptions === null;
    nameInput.disabled = busy;
  };

  /** Mostra l'anteprima generata oppure il testo dell'area di trascinamento. */
  const showPreview = (blob: Blob | null): void => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = blob ? URL.createObjectURL(blob) : null;
    previewImage.hidden = !previewUrl;
    if (previewUrl) {
      previewImage.src = previewUrl;
      previewImage.alt = `Anteprima ${nameInput.value.trim() || 'della presa'}`;
    } else {
      previewImage.removeAttribute('src');
    }
    dropzone.dataset.hasPreview = String(!!previewUrl);
    dropText.hidden = !!previewUrl;
  };

  /** Aggiorna il riquadro di confronto colore. */
  const showColor = (state: ColorMatch | 'empty' | 'pending', detected: string | null): void => {
    colorBox.dataset.match = state;
    // Lo sfondo a scacchi indica l'assenza di colore: un colore rilevato lo sostituisce.
    detectedSwatch.style.background = detected ?? '';
    detectedText.textContent = detected ? detected.toUpperCase() : '—';
    switch (state) {
      case 'empty': verdict.textContent = 'Scegli un modello per confrontare il colore.'; break;
      case 'pending': verdict.textContent = 'Analisi del colore...'; break;
      case 'in-line': verdict.textContent = 'In linea con il colore del set.'; break;
      case 'different': verdict.textContent = 'Diverso dal colore del set: ti chiederemo conferma prima di aggiungerla.'; break;
      case 'unknown': verdict.textContent = 'Colore non rilevato: la presa potrà essere aggiunta senza controllo.'; break;
    }
  };

  /** Riporta il dialog allo stato iniziale per la presa successiva, conservando l'ancoraggio scelto. */
  const resetForNext = (): void => {
    analysisGeneration += 1;
    analyzed = null;
    analyzing = false;
    autoName = '';
    nameInput.value = '';
    typeSelect.value = '';
    fileInput.value = '';
    fileName.textContent = '';
    sizeText.hidden = true;
    showPreview(null);
    showColor('empty', null);
    updateControls();
  };

  /** Valida e analizza il file scelto: anteprima, colore rilevato e misure. */
  const selectFile = async (file: File): Promise<void> => {
    const generation = ++analysisGeneration;
    analyzed = null;
    analyzing = true;
    error.textContent = '';
    status.textContent = `Analisi di ${file.name}...`;
    fileName.textContent = file.name;
    sizeText.hidden = true;
    showPreview(null);
    showColor('pending', null);
    updateControls();
    const proposedName = holdNameFromFile(file.name).slice(0, HOLD_NAME_MAX_LENGTH);
    if (nameInput.value.trim() === '' || nameInput.value === autoName) nameInput.value = proposedName;
    autoName = proposedName;

    let result: AnalyzedHold | null = null;
    let failure: string | null = null;
    const check = await checkGlbFile(file);
    if (!check.ok) {
      failure = `File scartato: ${check.reason}.`;
    } else {
      let model: Group | undefined;
      try {
        model = await parseHoldGlb(await file.arrayBuffer());
        let color: string | null = null;
        try { color = detectHoldColor(model); } catch { color = null; }
        const dimensions = measureHold(model);
        let preview: Blob | null = null;
        try { preview = await renderer.renderModel(model); } catch { preview = null; }
        result = { file, preview, color, dimensions };
      } catch (problem) {
        failure = toAppError(problem, 'Modello GLB non leggibile.').publicMessage;
      } finally {
        if (model) disposeObject3D(model);
      }
    }
    if (closed || generation !== analysisGeneration) return;
    analyzing = false;
    if (!result) {
      fileName.textContent = '';
      fileInput.value = '';
      showColor('empty', null);
      status.textContent = '';
      error.textContent = failure ?? 'Modello GLB non leggibile.';
      updateControls();
      return;
    }
    analyzed = result;
    showPreview(result.preview);
    showColor(classifyHoldColor(result.color, set.color), result.color);
    if (result.dimensions) {
      const { widthMm, heightMm, depthMm } = result.dimensions;
      sizeText.textContent = `Ingombro: ${formatMillimeters(widthMm)} × ${formatMillimeters(heightMm)} × ${formatMillimeters(depthMm)} (L × A × P)`;
      sizeText.hidden = false;
    }
    status.textContent = result.preview ? 'Modello pronto: completa i dati e aggiungi la presa.' : 'Modello pronto (anteprima non generata): completa i dati e aggiungi la presa.';
    updateControls();
  };

  /** Valida i dati, chiede conferma se il colore non e in linea e carica la presa. */
  const submitHold = async (keepOpen: boolean): Promise<void> => {
    if (busy || analyzing) return;
    error.textContent = '';
    if (!analyzed) {
      error.textContent = 'Scegli il file GLB della presa.';
      return;
    }
    const current = analyzed;
    const normalized = normalizeHoldUpdateInput({ name: nameInput.value, type: typeSelect.value, anchoring: anchoringSelect.value });
    for (const element of [nameInput, typeSelect, anchoringSelect]) element.removeAttribute('aria-invalid');
    if ('error' in normalized) {
      error.textContent = normalized.error;
      const field = normalized.field === 'name' ? nameInput : normalized.field === 'type' ? typeSelect : anchoringSelect;
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      return;
    }
    if (current.color && classifyHoldColor(current.color, set.color) === 'different') {
      const confirmed = await confirmDialog({
        title: 'Colore diverso dal set',
        message: colorMismatchMessage(current.color, set.color),
        confirmLabel: 'Aggiungi comunque',
        warning: true,
      });
      if (!confirmed || closed) return;
    }
    busy = true;
    updateControls();
    status.textContent = `Caricamento di «${normalized.value.name}»...`;
    try {
      const created = await uploadHold(set.id, current.file, current.file.name, {
        ...normalized.value, color: current.color,
      }, current.preview);
      added += 1;
      options.onAdded(created);
      if (closed) return;
      counter.hidden = false;
      counter.textContent = added === 1 ? '1 presa aggiunta' : `${added} prese aggiunte`;
      if (!keepOpen) {
        busy = false;
        dialog.close();
        return;
      }
      resetForNext();
      status.textContent = `Presa «${holdDisplayName(created)}» aggiunta. Scegli il file della presa successiva.`;
    } catch (failure) {
      status.textContent = '';
      error.textContent = toAppError(failure, 'Impossibile caricare la presa.').publicMessage;
    } finally {
      busy = false;
      if (!closed) updateControls();
    }
  };

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) void selectFile(file);
  });
  dropzone.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
    dropzone.dataset.dragging = 'true';
  });
  dropzone.addEventListener('dragleave', () => { delete dropzone.dataset.dragging; });
  dropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    delete dropzone.dataset.dragging;
    if (busy) return;
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length === 0) return;
    void selectFile(files[0]).then(() => {
      if (files.length > 1 && !closed) status.textContent = `${status.textContent} Considerato solo il primo dei ${files.length} file trascinati.`;
    });
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void submitHold(false);
  });
  addAndContinue.addEventListener('click', () => void submitHold(true));
  nameInput.addEventListener('input', () => { if (nameInput.value !== autoName) autoName = ''; });
  document.body.append(dialog);
  updateControls();

  void fetchHoldOptions().then((loaded) => {
    if (closed) return;
    holdOptions = loaded;
    fillOptionSelect(typeSelect, loaded.holdTypes, null);
    fillOptionSelect(anchoringSelect, loaded.anchorings, null);
    updateControls();
  }, (failure: unknown) => {
    if (closed) return;
    error.textContent = `${toAppError(failure, 'Impossibile caricare tipologie e ancoraggi.').publicMessage} Chiudi e riprova.`;
    typeSelect.replaceChildren(new Option('Non disponibile', ''));
    anchoringSelect.replaceChildren(new Option('Non disponibile', ''));
  });

  return new Promise((resolve) => {
    cancel.addEventListener('click', () => { if (!busy) dialog.close(); });
    dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
    dialog.addEventListener('close', () => {
      closed = true;
      analysisGeneration += 1;
      renderer.dispose();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      dialog.remove();
      resolve(added);
    }, { once: true });
    dialog.showModal();
    fileInput.focus();
  });
}

/** Opzioni del dialog di modifica di una presa. */
export interface EditHoldDialogOptions {
  readonly setId: string;
  readonly hold: HoldManifest;
}

/** Dialog "Modifica presa": nome, tipologia e ancoraggio. Risolve con il manifest aggiornato o null. */
export function editHoldDialog(options: EditHoldDialogOptions): Promise<HoldManifest | null> {
  const { hold } = options;
  const dialog = document.createElement('dialog');
  dialog.className = 'app-dialog';
  dialog.dataset.editHoldDialog = '';
  dialog.setAttribute('aria-labelledby', 'edit-hold-title');
  // Markup statico: i valori della presa vengono assegnati come proprieta dei campi.
  dialog.innerHTML = `
    <form class="app-dialog-body" novalidate data-edit-hold-form>
      <h2 id="edit-hold-title">Modifica presa</h2>
      <label class="field">
        <span>Nome <span class="field-required" aria-hidden="true">*</span></span>
        <input type="text" name="name" maxlength="${HOLD_NAME_MAX_LENGTH}" autocomplete="off" data-edit-hold-name>
      </label>
      <label class="field">
        <span>Tipologia <span class="field-required" aria-hidden="true">*</span></span>
        <select name="type" required disabled data-edit-hold-type><option value="">Caricamento…</option></select>
      </label>
      <label class="field">
        <span>Ancoraggio <span class="field-required" aria-hidden="true">*</span></span>
        <select name="anchoring" required disabled data-edit-hold-anchoring><option value="">Caricamento…</option></select>
      </label>
      <p class="form-error" role="alert" data-edit-hold-error></p>
      <div class="dialog-actions">
        <button type="button" class="secondary" data-edit-hold-cancel>Annulla</button>
        <button type="submit" disabled data-edit-hold-submit>Salva modifiche</button>
      </div>
    </form>
  `;
  const form = requiredElement<HTMLFormElement>(dialog, '[data-edit-hold-form]');
  const nameInput = requiredElement<HTMLInputElement>(dialog, '[data-edit-hold-name]');
  const typeSelect = requiredElement<HTMLSelectElement>(dialog, '[data-edit-hold-type]');
  const anchoringSelect = requiredElement<HTMLSelectElement>(dialog, '[data-edit-hold-anchoring]');
  const error = requiredElement<HTMLElement>(dialog, '[data-edit-hold-error]');
  const submit = requiredElement<HTMLButtonElement>(dialog, '[data-edit-hold-submit]');
  const cancel = requiredElement<HTMLButtonElement>(dialog, '[data-edit-hold-cancel]');
  nameInput.value = holdDisplayName(hold);
  document.body.append(dialog);
  let closed = false;

  void fetchHoldOptions().then((loaded) => {
    if (closed) return;
    fillOptionSelect(typeSelect, loaded.holdTypes, hold.type);
    fillOptionSelect(anchoringSelect, loaded.anchorings, hold.anchoring);
    typeSelect.disabled = false;
    anchoringSelect.disabled = false;
    submit.disabled = false;
  }, (failure: unknown) => {
    if (!closed) error.textContent = toAppError(failure, 'Impossibile caricare tipologie e ancoraggi.').publicMessage;
  });

  return new Promise((resolve) => {
    let saved: HoldManifest | null = null;
    let busy = false;
    cancel.addEventListener('click', () => { if (!busy) dialog.close(); });
    dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
    dialog.addEventListener('close', () => {
      closed = true;
      dialog.remove();
      resolve(saved);
    }, { once: true });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy || submit.disabled) return;
      const normalized = normalizeHoldUpdateInput({ name: nameInput.value, type: typeSelect.value, anchoring: anchoringSelect.value });
      for (const element of [nameInput, typeSelect, anchoringSelect]) element.removeAttribute('aria-invalid');
      if ('error' in normalized) {
        error.textContent = normalized.error;
        const field = normalized.field === 'name' ? nameInput : normalized.field === 'type' ? typeSelect : anchoringSelect;
        field.setAttribute('aria-invalid', 'true');
        field.focus();
        return;
      }
      busy = true;
      submit.disabled = true;
      cancel.disabled = true;
      error.textContent = 'Salvataggio...';
      try {
        saved = await updateHold(options.setId, hold.id, normalized.value);
        dialog.close();
      } catch (failure) {
        error.textContent = toAppError(failure, 'Impossibile aggiornare la presa.').publicMessage;
      } finally {
        busy = false;
        submit.disabled = false;
        cancel.disabled = false;
      }
    });
    dialog.showModal();
    nameInput.focus();
  });
}
