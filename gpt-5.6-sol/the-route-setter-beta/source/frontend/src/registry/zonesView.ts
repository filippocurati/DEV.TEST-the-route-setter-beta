import { createZone, fetchZones, uploadZonePhoto, type Zone } from '../api/routeApi';
import { nameDescriptionDialog } from '../app/dialogs';
import { el, plural } from '../app/dom';
import { formatRoute } from '../app/router';
import type { AppView, ViewContext } from '../app/view';
import { toAppError } from '../errors/AppError';
import { cardMedia, cardSection, createRegistryPage, placeholderText } from './registryPage';

/** Elenco delle zone come schede affiancate, con la scheda per crearne una nuova. */
export function mountZonesView(container: HTMLElement, context: ViewContext): AppView {
  const page = createRegistryPage(container, {
    view: 'zones',
    title: 'Anagrafica vie',
    breadcrumbs: [{ label: 'Zone' }],
  });
  page.subtitle.hidden = false;
  page.subtitle.textContent = 'Le zone sono le pareti della palestra. Entra in una zona per vedere le sue vie.';
  const controller = new AbortController();
  let disposed = false;

  /** Ricarica l'elenco delle zone. */
  async function load(): Promise<void> {
    page.content.replaceChildren(placeholderText('Caricamento zone...'));
    try {
      const zones = await fetchZones(controller.signal);
      if (!disposed) render(zones);
    } catch (error) {
      if (disposed) return;
      page.content.replaceChildren(placeholderText('Zone non disponibili.'));
      page.show(context.reporter.report(error, 'Zones', 'Impossibile caricare le zone.'), 'error');
    }
  }

  /** Disegna le schede delle zone e la scheda di creazione. */
  function render(zones: readonly Zone[]): void {
    const { section, grid } = cardSection('Zone', { zoneList: '' });
    grid.append(...zones.map(zoneCard));
    const create = el('button', { className: 'card card-create', attrs: { type: 'button' }, dataset: { newZone: '' } }, [
      el('span', { className: 'card-create-icon', text: '+', attrs: { 'aria-hidden': 'true' } }),
      el('span', { className: 'card-title', text: 'Nuova zona' }),
      el('span', { className: 'card-text', text: 'Aggiungi una parete con nome, descrizione e foto.' }),
    ]);
    create.addEventListener('click', () => void createNewZone());
    grid.append(create);
    page.content.replaceChildren(section);
    if (zones.length === 0) page.show('Nessuna zona: crea la prima zona per iniziare.');
  }

  /** Apre il modulo di creazione e salva zona e foto. */
  async function createNewZone(): Promise<void> {
    let created: Zone | null = null;
    const saved = await nameDescriptionDialog({
      title: 'Nuova zona',
      submitLabel: 'Crea zona',
      photo: { currentUrl: null },
      onSubmit: async (values) => {
        try {
          created ??= await createZone({ name: values.name, description: values.description });
        } catch (error) {
          return toAppError(error, 'Impossibile creare la zona.').publicMessage;
        }
        if (values.photo) {
          try {
            await uploadZonePhoto(created.id, values.photo);
          } catch (error) {
            // La zona esiste gia: lo si dice chiaramente, la foto si puo ricaricare dalla zona.
            if (!disposed) {
              page.show(`Zona "${created.name}" creata, ma la foto non e stata salvata: `
                + `${toAppError(error, 'Impossibile salvare la foto della zona.').publicMessage}`, 'error');
            }
            return null;
          }
        }
        if (!disposed) page.show(`Zona "${created.name}" creata.`);
        return null;
      },
    });
    if (saved && !disposed) await load();
  }

  void load();
  const flash = context.takeFlash();
  if (flash) page.show(flash);
  return {
    dispose: () => {
      disposed = true;
      controller.abort();
    },
    notify: (message) => page.show(message, 'error'),
  };
}

/** Scheda di una zona: foto, nome, descrizione e numero di vie. */
function zoneCard(zone: Zone): HTMLElement {
  const card = el('a', { className: 'card', dataset: { zoneId: zone.id } }, [
    cardMedia(zone.photoUrl, `Foto della zona ${zone.name}`, 'Nessuna foto'),
    el('div', { className: 'card-body' }, [
      el('h3', { className: 'card-title', text: zone.name }),
      zone.description ? el('p', { className: 'card-text', text: zone.description }) : null,
      el('p', { className: 'card-meta', text: plural(zone.routeCount, 'via', 'vie') }),
    ]),
  ]);
  card.href = formatRoute({ view: 'zone', zoneId: zone.id });
  return card;
}
