import { AppError } from '../errors/AppError';
import { ErrorReporter } from '../errors/ErrorReporter';

/**
 * Traduce gli errori delle viste di anagrafica in messaggi sicuri: gli errori di validazione
 * dell'utente (categoria UI) non vengono registrati, gli altri passano al reporter diagnostico.
 */
export class ViewErrors {
  private readonly reporter = new ErrorReporter(() => {});

  /** Restituisce il messaggio pubblico da mostrare per l'errore. */
  message(error: unknown, component: string, fallback: string): string {
    if (error instanceof AppError && error.category === 'UI') return error.publicMessage;
    return this.reporter.report(error, component, fallback);
  }

  /** Interrompe gli invii diagnostici in sospeso della vista. */
  dispose(): void {
    this.reporter.dispose();
  }
}
