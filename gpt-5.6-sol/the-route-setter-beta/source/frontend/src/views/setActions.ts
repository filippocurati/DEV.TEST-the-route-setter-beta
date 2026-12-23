import { confirmDialog, setFormDialog } from '../app/setDialogs';
import { holdCountLabel } from '../app/dom';
import { createHoldSet, deleteHoldSet, updateHoldSet, type HoldSet } from '../api/holdSetApi';

/** Apre il form di creazione e restituisce il set creato, oppure null se annullato. */
export async function createSetFlow(): Promise<HoldSet | null> {
  let created: HoldSet | null = null;
  await setFormDialog({
    title: 'Nuovo set di prese',
    submitLabel: 'Crea set',
    submit: async (input) => { created = await createHoldSet(input); },
  });
  return created;
}

/**
 * Apre il form di modifica di nome, descrizione e colore. Il colore del set e solo indicativo:
 * cambiarlo non modifica le prese ne le loro anteprime. Restituisce null se l'utente annulla.
 */
export async function editSetFlow(set: HoldSet): Promise<HoldSet | null> {
  let updated: HoldSet | null = null;
  await setFormDialog({
    title: 'Modifica set di prese',
    submitLabel: 'Salva modifiche',
    initial: { name: set.name, description: set.description, color: set.color },
    hint: set.holdCount > 0
      ? `Il colore è indicativo: cambiarlo non modifica le prese già presenti nel set (${holdCountLabel(set.holdCount)}).`
      : undefined,
    submit: async (input) => { updated = await updateHoldSet(set.id, input); },
  });
  return updated;
}

/** Chiede conferma ed elimina il set; restituisce true se eliminato. */
export async function deleteSetFlow(set: HoldSet): Promise<boolean> {
  const confirmed = await confirmDialog({
    title: 'Eliminare il set?',
    message: set.holdCount > 0
      ? `Il set "${set.name}" verrà eliminato definitivamente insieme a ${holdCountLabel(set.holdCount)}.`
      : `Il set "${set.name}" verrà eliminato definitivamente.`,
    confirmLabel: 'Elimina set',
    danger: true,
  });
  if (!confirmed) return false;
  await deleteHoldSet(set.id);
  return true;
}
