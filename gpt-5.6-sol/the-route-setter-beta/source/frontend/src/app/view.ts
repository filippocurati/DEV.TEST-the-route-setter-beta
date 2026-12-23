import type { ErrorReporter } from '../errors/ErrorReporter';
import type { AppRoute, FlashNotice } from './router';

/** Opzioni di una navigazione richiesta dall'applicazione. */
export interface NavigateOptions {
  /** Messaggio da mostrare nella vista di destinazione (ad esempio l'esito di un'azione). */
  readonly flash?: string;
  /** Ricarica la vista anche se la destinazione coincide con quella corrente. */
  readonly force?: boolean;
  /** Sostituisce la voce corrente della cronologia invece di aggiungerne una (reindirizzamenti). */
  readonly replace?: boolean;
}

/** Servizi condivisi offerti alle viste dalla shell dell'applicazione. */
export interface ViewContext {
  readonly reporter: ErrorReporter;
  /** Cambia vista passando dal controllo di uscita della vista corrente. */
  navigate(route: AppRoute, options?: NavigateOptions): void;
  /** Consuma il messaggio lasciato dalla navigazione precedente. */
  takeFlash(): string | null;
  /** Avviso persistito in sessionStorage dalla vista precedente (sopravvive al ricaricamento della pagina). */
  readonly notice: FlashNotice | null;
}

/** Vista montata nel contenitore applicativo; dispose rilascia ogni risorsa e listener globale. */
export interface AppView {
  /** Rilascia scena, listener, timer e object URL; chiamate ripetute sono innocue. */
  dispose(): void;
  /** Chiede conferma prima di lasciare la vista; false annulla la navigazione. */
  canLeave?(): Promise<boolean>;
  /** Mostra un messaggio sicuro proveniente dal reporter globale. */
  notify?(message: string): void;
}

/** Crea la vista corrispondente a una destinazione. */
export type ViewFactory = (root: HTMLElement, route: AppRoute, context: ViewContext) => AppView;
