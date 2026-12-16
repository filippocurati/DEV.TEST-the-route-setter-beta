/** Stato del salvataggio mostrato dall'indicatore dell'editor. */
export type SaveIndicatorState = 'clean' | 'dirty' | 'saving' | 'error' | 'readonly';

/** Istantanea dello stato di salvataggio. */
export interface UnsavedSnapshot {
  readonly dirty: boolean;
  readonly state: SaveIndicatorState;
  readonly label: string;
}

const LABELS: Readonly<Record<SaveIndicatorState, string>> = Object.freeze({
  clean: 'Tutto salvato',
  dirty: 'Modifiche non salvate',
  saving: 'Salvataggio in corso...',
  error: 'Modifiche non salvate',
  readonly: 'Sola lettura',
});

/**
 * Deriva le modifiche non salvate dal contatore delle mutazioni della scena (`changeCount`),
 * confrontandolo con il valore registrato all'ultimo salvataggio riuscito.
 * Il contatore e catturato prima dell'invio: una modifica fatta durante il salvataggio resta non salvata.
 */
export class UnsavedTracker {
  private savedCount: number;
  private currentCount: number;
  private saving = false;
  private failed = false;
  private readonly readOnly: boolean;

  /** Parte da una scena appena ripristinata, quindi allineata al salvato. */
  constructor(initialCount: number, readOnly = false) {
    this.savedCount = initialCount;
    this.currentCount = initialCount;
    this.readOnly = readOnly;
  }

  /** Registra il valore corrente del contatore della scena. */
  update(changeCount: number): void {
    this.currentCount = changeCount;
  }

  /** Segnala l'inizio di un salvataggio e restituisce il contatore catturato da confermare. */
  beginSave(): number {
    this.saving = true;
    this.failed = false;
    return this.currentCount;
  }

  /** Conferma il salvataggio del contenuto relativo al contatore catturato. */
  completeSave(savedCount: number): void {
    this.saving = false;
    this.failed = false;
    this.savedCount = savedCount;
  }

  /** Registra un salvataggio fallito: le modifiche restano non salvate. */
  failSave(): void {
    this.saving = false;
    this.failed = true;
  }

  /** Vero se esistono mutazioni confermate successive all'ultimo salvataggio. */
  get dirty(): boolean {
    return !this.readOnly && this.currentCount !== this.savedCount;
  }

  /** Stato sintetico per l'indicatore e per le conferme di uscita. */
  snapshot(): UnsavedSnapshot {
    let state: SaveIndicatorState;
    if (this.readOnly) state = 'readonly';
    else if (this.saving) state = 'saving';
    else if (this.dirty) state = this.failed ? 'error' : 'dirty';
    else state = 'clean';
    return { dirty: this.dirty, state, label: LABELS[state] };
  }
}
