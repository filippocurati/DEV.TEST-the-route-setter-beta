import { confirmDialog, setFormDialog } from '../app/dialogs';
import { holdCountLabel } from '../app/dom';
import { createHoldSet, deleteHoldSet, updateHoldSet, type HoldSet } from '../api/holdSetApi';
import { regenerateSetPreviews, regenerationSummary, type RegenerationResult } from '../holds/previewRegeneration';

/** Esito della modifica di un set, con l'eventuale rigenerazione delle anteprime. */
export interface EditSetOutcome {
  readonly set: HoldSet;
  readonly regeneration: RegenerationResult | null;
  readonly message: string;
}

/** Apre il form di creazione e restituisce il set creato, oppure null se annullato. */
export async function createSetFlow(): Promise<HoldSet | null> {
  let created: HoldSet | null = null;
  await setFormDialog({
    title: 'Nuovo set di prese',
    submitLabel: 'Crea set',
    hint: 'Tutte le prese del set verranno mostrate con questo colore.',
    submit: async (input) => { created = await createHoldSet(input); },
  });
  return created;
}

/**
 * Apre il form di modifica; se il colore cambia rigenera le anteprime di tutte le prese del set,
 * notificando l'avanzamento. Restituisce null se l'utente annulla.
 */
export async function editSetFlow(set: HoldSet, onProgress: (message: string) => void): Promise<EditSetOutcome | null> {
  let updated: HoldSet | null = null;
  await setFormDialog({
    title: 'Modifica set di prese',
    submitLabel: 'Salva modifiche',
    initial: { description: set.description, color: set.color },
    hint: set.holdCount > 0
      ? `Cambiando colore verranno rigenerate le anteprime di ${holdCountLabel(set.holdCount)}.`
      : undefined,
    submit: async (input) => { updated = await updateHoldSet(set.id, input); },
  });
  const saved = updated as HoldSet | null;
  if (!saved) return null;
  if (saved.color.toLowerCase() === set.color.toLowerCase()) {
    return { set: saved, regeneration: null, message: 'Set aggiornato.' };
  }
  const regeneration = await regenerateSetPreviews(saved.id, saved.color, (done, total, current) => {
    onProgress(current
      ? `Rigenerazione anteprime ${done + 1}/${total}: ${current}...`
      : `Rigenerazione anteprime completata (${total}/${total}).`);
  });
  return { set: saved, regeneration, message: `Set aggiornato. ${regenerationSummary(regeneration)}` };
}

/** Chiede conferma ed elimina il set; restituisce true se eliminato. */
export async function deleteSetFlow(set: HoldSet): Promise<boolean> {
  const confirmed = await confirmDialog({
    title: 'Eliminare il set?',
    message: set.holdCount > 0
      ? `Il set "${set.description}" verrà eliminato definitivamente insieme a ${holdCountLabel(set.holdCount)}.`
      : `Il set "${set.description}" verrà eliminato definitivamente.`,
    confirmLabel: 'Elimina set',
    danger: true,
  });
  if (!confirmed) return false;
  await deleteHoldSet(set.id);
  return true;
}
