import { fetchHoldSets, type HoldSet } from '../api/holdSetApi';
import { availabilityLabel, fetchHoldUsage, placedHolds, type HoldUsage } from '../api/holdUsageApi';
import {
  createRoute,
  createZone,
  fetchZones,
  MAX_CHAIN_NUMBER_LENGTH,
  uploadZonePhoto,
  validateZonePhoto,
  type Zone,
} from '../api/routeApi';
import { createColorSwatch, el } from '../app/dom';
import { formatRoute } from '../app/router';
import type { AppView, ViewContext } from '../app/view';
import { toAppError } from '../errors/AppError';
import { createRegistryPage, placeholderText } from './registryPage';

const NEW_ZONE = '__nuova__';

/** Creazione guidata di una via: zona (esistente o nuova), set di prese, nome e descrizione, poi apertura dell'editor. */
export function mountNewRouteView(container: HTMLElement, presetZoneId: string | null, context: ViewContext): AppView {
  const page = createRegistryPage(container, {
    view: 'new-route',
    title: 'Nuova via',
    breadcrumbs: [{ label: 'Tracciatura', route: { view: 'zones' } }, { label: 'Nuova via' }],
  });
  page.subtitle.hidden = false;
  page.subtitle.textContent = 'Indica zona, set di prese e nome della via: poi si apre la parete 3D per posizionare le prese del set.';
  const controller = new AbortController();
  let disposed = false;
  let previewUrl: string | null = null;

  /** Rilascia l'object URL dell'anteprima foto. */
  function revokePreview(): void {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }

  /** Disegna il modulo con le zone e i set esistenti. */
  function render(zones: readonly Zone[], sets: readonly HoldSet[], usages: readonly HoldUsage[]): void {
    const form = el('form', { className: 'app-form registry-form', attrs: { novalidate: '' }, dataset: { newRouteForm: '' } });
    const zoneSelect = el('select', { attrs: { name: 'zone' } });
    for (const zone of zones) {
      const option = el('option', { text: zone.name });
      option.value = zone.id;
      zoneSelect.append(option);
    }
    const newZoneOption = el('option', { text: 'Nuova zona...' });
    newZoneOption.value = NEW_ZONE;
    zoneSelect.append(newZoneOption);
    zoneSelect.value = presetZoneId && zones.some((zone) => zone.id === presetZoneId)
      ? presetZoneId
      : zones[0]?.id ?? NEW_ZONE;

    const zoneName = el('input', { attrs: { type: 'text', name: 'zoneName', maxlength: '80', autocomplete: 'off' } });
    const zoneDescription = el('textarea', { attrs: { name: 'zoneDescription', maxlength: '2000', rows: '2' } });
    const zonePhoto = el('input', { attrs: { type: 'file', name: 'zonePhoto', accept: 'image/jpeg,image/png,image/webp' } });
    const photoPreview = el('div', { className: 'photo-preview', dataset: { photoPreview: '' } }, [el('span', { text: 'Nessuna foto' })]);
    const newZoneFields = el('fieldset', { className: 'new-zone-fields', dataset: { newZoneFields: '' } }, [
      el('legend', { text: 'Nuova zona' }),
      el('label', {}, ['Nome della zona', zoneName]),
      el('label', {}, ['Descrizione della zona', zoneDescription]),
      el('label', {}, ['Foto della zona (JPEG, PNG o WebP, massimo 10 MB)', zonePhoto]),
      photoPreview,
    ]);
    const syncZoneFields = (): void => { newZoneFields.hidden = zoneSelect.value !== NEW_ZONE; };
    zoneSelect.addEventListener('change', syncZoneFields);
    syncZoneFields();

    const error = el('p', { className: 'form-error', attrs: { 'aria-live': 'assertive' }, dataset: { formError: '' } });
    zonePhoto.addEventListener('change', () => {
      error.textContent = '';
      revokePreview();
      const file = zonePhoto.files?.[0];
      if (!file) {
        photoPreview.replaceChildren(el('span', { text: 'Nessuna foto' }));
        return;
      }
      const problem = validateZonePhoto(file);
      if (problem) {
        error.textContent = problem;
        zonePhoto.value = '';
        photoPreview.replaceChildren(el('span', { text: 'Nessuna foto' }));
        return;
      }
      previewUrl = URL.createObjectURL(file);
      const image = el('img', { attrs: { alt: 'Anteprima della foto scelta' } });
      image.src = previewUrl;
      photoPreview.replaceChildren(image);
    });

    const setChoice = holdSetChoice(sets, usages);
    const routeName = el('input', { attrs: { type: 'text', name: 'routeName', maxlength: '80', required: '', autocomplete: 'off' } });
    const chainNumber = el('input', {
      attrs: { type: 'text', name: 'chainNumber', maxlength: String(MAX_CHAIN_NUMBER_LENGTH), autocomplete: 'off' },
    });
    const routeDescription = el('textarea', { attrs: { name: 'routeDescription', maxlength: '2000', rows: '3' } });
    const submit = el('button', { text: 'Crea la via e inizia a tracciare', attrs: { type: 'submit' } });
    form.append(
      el('label', {}, ['Zona', zoneSelect]),
      newZoneFields,
      setChoice.element,
      el('label', {}, ['Nome della via', routeName]),
      el('label', {}, ['Numero catena', chainNumber]),
      el('label', {}, ['Descrizione della via', routeDescription]),
      error,
      el('div', { className: 'dialog-actions' }, [submit]),
    );

    let createdZone: Zone | null = null;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void (async () => {
        const wantsNewZone = zoneSelect.value === NEW_ZONE;
        const name = routeName.value.trim();
        if (wantsNewZone && !zoneName.value.trim()) {
          error.textContent = 'Indica il nome della nuova zona.';
          zoneName.focus();
          return;
        }
        const holdSetId = setChoice.selected();
        if (holdSetId === null) {
          error.textContent = 'Scegli il set di prese con cui tracciare la via.';
          setChoice.focus();
          return;
        }
        if (!name) {
          error.textContent = 'Il nome della via e obbligatorio.';
          routeName.focus();
          return;
        }
        submit.disabled = true;
        error.textContent = '';
        try {
          let zoneId = zoneSelect.value;
          if (wantsNewZone) {
            // Un nuovo invio dopo un errore riusa la zona gia creata invece di duplicarla.
            createdZone ??= await createZone({ name: zoneName.value.trim(), description: zoneDescription.value.trim() });
            zoneId = createdZone.id;
            const photo = zonePhoto.files?.[0];
            if (photo) {
              try {
                await uploadZonePhoto(zoneId, photo);
              } catch (photoError) {
                error.textContent = `Zona creata, ma la foto non e stata salvata: ${toAppError(photoError, 'Impossibile salvare la foto della zona.').publicMessage}`
                  + ' Puoi riprovare dalla pagina della zona.';
                zonePhoto.value = '';
              }
            }
          }
          const route = await createRoute(zoneId, {
            name, description: routeDescription.value.trim(), chainNumber: chainNumber.value.trim(), holdSetId,
          });
          if (disposed) return;
          context.navigate({ view: 'editor', routeId: route.id, revision: 1 }, { flash: `Via "${route.name}" creata.` });
        } catch (failure) {
          if (!disposed) error.textContent = toAppError(failure, 'Impossibile creare la via.').publicMessage;
        } finally {
          submit.disabled = false;
        }
      })();
    });
    page.content.replaceChildren(form);
    (zones.length === 0 ? zoneName : routeName).focus();
  }

  /** Carica zone e set fra cui scegliere. */
  async function load(): Promise<void> {
    page.content.replaceChildren(placeholderText('Caricamento zone e set...'));
    try {
      const [zones, sets, usages] = await Promise.all([
        fetchZones(controller.signal), fetchHoldSets(controller.signal), fetchHoldUsage(undefined, controller.signal),
      ]);
      if (!disposed) render(zones, sets, usages);
    } catch (error) {
      if (disposed) return;
      page.content.replaceChildren(placeholderText('Zone o set di prese non disponibili.'));
      page.show(context.reporter.report(error, 'NewRoute', 'Impossibile caricare zone e set di prese.'), 'error');
    }
  }

  void load();
  return {
    dispose: () => {
      disposed = true;
      controller.abort();
      revokePreview();
    },
    notify: (message) => page.show(message, 'error'),
  };
}

/** Scelta del set di prese della via. */
interface HoldSetChoice {
  readonly element: HTMLElement;
  /** Set scelto, null se nessuno. */
  selected(): string | null;
  /** Porta il focus sulla prima opzione utilizzabile. */
  focus(): void;
}

/** Elenco dei set come opzioni con colore, nome e prese disponibili; i set senza prese disponibili si vedono ma non si scelgono. */
function holdSetChoice(sets: readonly HoldSet[], usages: readonly HoldUsage[]): HoldSetChoice {
  const usedCounts = new Map(sets.map((set) => [set.id, placedHolds(usages, set.id).size]));
  const usable = sets.filter((set) => set.holdCount > usedCounts.get(set.id)!);
  const registry = el('a', { text: 'Magazzino prese', dataset: { openRegistry: '' } });
  registry.href = formatRoute({ view: 'registry' });
  const radios = sets.map((set) => {
    const radio = el('input', { attrs: { type: 'radio', name: 'holdSet', value: set.id } });
    radio.disabled = !usable.includes(set);
    // Con un solo set utilizzabile non c'e nulla da scegliere.
    radio.checked = usable.length === 1 && usable[0].id === set.id;
    return radio;
  });
  const element = el('fieldset', { className: 'set-options', dataset: { holdSetChoice: '' } }, [
    el('legend', { text: 'Set di prese' }),
    ...sets.map((set, index) => el('label', { className: 'set-option', dataset: { holdSetOption: set.id } }, [
      radios[index],
      createColorSwatch(set.color),
      el('span', { className: 'set-option-name', text: set.name }),
      el('span', { className: 'card-meta', text: availabilityLabel(set.holdCount, usedCounts.get(set.id)!) }),
    ])),
    usable.length === 0
      ? el('p', { className: 'card-meta set-options-note' }, ['Nessun set con prese disponibili: creane uno o carica altre prese dal ', registry, '.'])
      : el('p', { className: 'card-meta set-options-note', text: 'La via usera solo le prese di questo set: la scelta non si cambia dopo la creazione.' }),
  ]);
  return {
    element,
    selected: () => radios.find((radio) => radio.checked)?.value ?? null,
    focus: () => (radios.find((radio) => !radio.disabled) ?? registry).focus(),
  };
}
