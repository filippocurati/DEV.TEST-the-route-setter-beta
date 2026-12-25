import { createZone, deleteZone, fetchZones, updateZone, uploadZonePhoto, type Zone } from '../api/routeApi';
import { confirmDialog, nameDescriptionDialog } from '../app/dialogs';
import { button, el, plural } from '../app/dom';
import { formatRoute } from '../app/router';
import type { AppView, ViewContext } from '../app/view';
import { toAppError } from '../errors/AppError';
import { cardMedia, cardSection, createRegistryPage, placeholderText } from './registryPage';

/**
 * Elenco delle zone come schede grandi affiancate, con la scheda per crearne una nuova.
 * Ogni scheda apre la zona e porta i comandi Modifica ed Elimina dell'anagrafica della zona.
 */
export function mountZonesView(container: HTMLElement, context: ViewContext): AppView {
  const page = createRegistryPage(container, {
    view: 'zones',
    title: 'Tracciatura',
    breadcrumbs: [{ label: 'Tracciatura' }],
  });
  page.subtitle.hidden = false;
  page.subtitle.textContent = 'Scegli la zona della palestra: vedrai tutte le sue vie e potrai tracciarne di nuove.';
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
    grid.classList.add('card-grid-zones');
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

  /** Scheda di una zona: foto intera, nome, descrizione, numero di vie e comandi della zona. */
  function zoneCard(zone: Zone): HTMLElement {
    const open = el('a', { className: 'card-link' }, [
      cardMedia(zone.photoUrl, `Foto della zona ${zone.name}`, 'Nessuna foto'),
      el('div', { className: 'card-body' }, [
        el('h3', { className: 'card-title', text: zone.name }),
        zone.description ? el('p', { className: 'card-text', text: zone.description }) : null,
        el('p', { className: 'card-meta', text: plural(zone.routeCount, 'via', 'vie') }),
      ]),
    ]);
    open.href = formatRoute({ view: 'zone', zoneId: zone.id });
    const edit = button('Modifica', () => void editZone(zone), {
      variant: 'secondary',
      dataset: { editZone: '' },
      attrs: { 'aria-label': `Modifica la zona ${zone.name}` },
    });
    const remove = button('Elimina', () => void removeZone(zone), {
      variant: 'danger',
      dataset: { deleteZone: '' },
      attrs: { 'aria-label': `Elimina la zona ${zone.name}` },
      disabled: zone.routeCount > 0,
      title: zone.routeCount > 0 ? 'Si possono eliminare solo le zone senza vie.' : undefined,
    });
    return el('article', { className: 'card zone-card', dataset: { zoneId: zone.id } }, [
      open,
      el('div', { className: 'card-actions' }, [edit, remove]),
    ]);
  }

  /** Modifica nome, descrizione ed eventualmente la foto della zona. */
  async function editZone(zone: Zone): Promise<void> {
    const saved = await nameDescriptionDialog({
      title: 'Modifica zona',
      submitLabel: 'Salva zona',
      initial: { name: zone.name, description: zone.description },
      photo: { currentUrl: zone.photoUrl },
      onSubmit: async (values) => {
        try {
          await updateZone(zone.id, { name: values.name, description: values.description });
        } catch (error) {
          return toAppError(error, 'Impossibile aggiornare la zona.').publicMessage;
        }
        if (values.photo) {
          try {
            await uploadZonePhoto(zone.id, values.photo);
          } catch (error) {
            return `Dati salvati, ma la foto non e stata salvata: ${toAppError(error, 'Impossibile salvare la foto della zona.').publicMessage}`;
          }
        }
        return null;
      },
    });
    if (saved && !disposed) {
      page.show('Zona aggiornata.');
      await load();
    }
  }

  /** Elimina una zona vuota dopo conferma; il backend rifiuta comunque le zone con vie. */
  async function removeZone(zone: Zone): Promise<void> {
    const confirmed = await confirmDialog({
      title: 'Eliminare la zona?',
      message: `La zona "${zone.name}" e la sua foto verranno eliminate definitivamente.`,
      confirmLabel: 'Elimina zona',
      danger: true,
    });
    if (!confirmed || disposed) return;
    try {
      await deleteZone(zone.id);
    } catch (error) {
      if (!disposed) page.show(toAppError(error, 'Impossibile eliminare la zona.').publicMessage, 'error');
      return;
    }
    if (disposed) return;
    page.show(`Zona "${zone.name}" eliminata.`);
    await load();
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

