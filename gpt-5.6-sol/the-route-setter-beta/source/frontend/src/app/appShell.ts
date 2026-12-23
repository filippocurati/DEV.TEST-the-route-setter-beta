import { ErrorReporter } from '../errors/ErrorReporter';
import { closeAllDialogs } from './dialogs';
import {
  formatRoute, parseRoute, requiresPageReload, sameRoute, takeFlashNotice, type AppRoute, type FlashNotice,
} from './router';
import type { AppView, NavigateOptions, ViewContext, ViewFactory } from './view';

/**
 * Shell dell'applicazione: router ad hash, ciclo di vita delle viste e reporter globale.
 * A ogni cambio di vista la precedente viene rilasciata prima di montare la successiva; entrare,
 * uscire o cambiare set nello spazio di lavoro della tracciatura ricarica invece la pagina.
 * Hash sconosciuti portano alla home e quelli non canonici vengono normalizzati, senza nuove voci di cronologia.
 */
export class AppShell {
  private readonly reporter: ErrorReporter;
  private current: AppView | null = null;
  private currentRoute: AppRoute | null = null;
  private flash: string | null = null;
  private navigating = false;
  private bypassHash: string | null = null;
  private fallbackNotice: HTMLElement | null = null;
  private started = false;

  /** Prepara la shell sul contenitore indicato senza ancora montare viste. */
  constructor(private readonly root: HTMLElement, private readonly factory: ViewFactory) {
    this.reporter = new ErrorReporter((message) => this.notify(message));
  }

  /** Installa i listener di pagina e monta la vista indicata dall'hash corrente. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.reporter.installGlobal();
    window.addEventListener('hashchange', () => void this.onHashChange());
    window.addEventListener('pagehide', (event) => {
      if (event.persisted) return;
      this.unmount();
      this.reporter.dispose();
    });
    // Una pagina ripristinata dalla cache di navigazione ha viste gia rilasciate: si ricarica.
    window.addEventListener('pageshow', (event) => { if (event.persisted) window.location.reload(); });
    this.mount(this.currentHashRoute());
  }

  /** Interpreta l'hash corrente, portando gli indirizzi sconosciuti alla home e normalizzando quelli non canonici. */
  private currentHashRoute(): AppRoute {
    const parsed = parseRoute(window.location.hash);
    const route: AppRoute = parsed.view === 'not-found' ? { view: 'home' } : parsed;
    const canonical = formatRoute(route);
    if (window.location.hash !== canonical) window.history.replaceState(window.history.state, '', canonical);
    return route;
  }

  /** Contesto condiviso consegnato alle viste. */
  private context(notice: FlashNotice | null): ViewContext {
    return {
      reporter: this.reporter,
      notice,
      navigate: (route, options) => void this.navigate(route, options),
      takeFlash: () => {
        const message = this.flash;
        this.flash = null;
        return message;
      },
    };
  }

  /** Navigazione applicativa: chiede conferma alla vista corrente prima di cambiare l'hash. */
  private async navigate(route: AppRoute, options: NavigateOptions = {}): Promise<void> {
    if (this.navigating) return;
    if (!options.force && this.currentRoute && sameRoute(this.currentRoute, route)) return;
    if (!(await this.confirmLeave())) return;
    this.flash = options.flash ?? null;
    const hash = formatRoute(route);
    if (options.replace) {
      // Nessun hashchange: la vista di destinazione si monta subito al posto della corrente.
      window.history.replaceState(window.history.state, '', hash);
      this.mount(route);
      return;
    }
    if (window.location.hash === hash) {
      this.mount(route);
      return;
    }
    this.bypassHash = hash;
    window.location.hash = hash;
  }

  /** Gestisce indietro/avanti del browser e le modifiche manuali dell'indirizzo. */
  private async onHashChange(): Promise<void> {
    const route = this.currentHashRoute();
    if (this.bypassHash !== null && window.location.hash === this.bypassHash) {
      this.bypassHash = null;
      this.mount(route);
      return;
    }
    this.bypassHash = null;
    if (this.currentRoute && sameRoute(this.currentRoute, route)) return;
    if (this.navigating) return;
    const previous = this.currentRoute;
    if (!(await this.confirmLeave())) {
      // Ripristina l'indirizzo della vista rimasta aperta senza generare un nuovo hashchange.
      if (previous) window.history.replaceState(window.history.state, '', formatRoute(previous));
      return;
    }
    this.flash = null;
    this.mount(route);
  }

  /** Interroga la vista corrente; una sola conferma alla volta. */
  private async confirmLeave(): Promise<boolean> {
    if (!this.current?.canLeave) return true;
    this.navigating = true;
    try {
      return await this.current.canLeave();
    } catch {
      return false;
    } finally {
      this.navigating = false;
    }
  }

  /** Rilascia la vista corrente e monta quella richiesta. */
  private mount(route: AppRoute): void {
    if (this.currentRoute && requiresPageReload(this.currentRoute, route)) {
      // L'hash indica gia la destinazione: la pagina nuova la monta senza risorse della sessione precedente.
      window.location.reload();
      return;
    }
    this.unmount();
    this.currentRoute = route;
    this.root.replaceChildren();
    try {
      document.title = 'The Route Setter';
      document.documentElement.dataset.route = route.view;
      this.current = this.factory(this.root, route, this.context(takeFlashNotice()));
    } catch (error) {
      this.current = null;
      this.notify(this.reporter.report(error, 'Router', 'Impossibile aprire la pagina richiesta.'));
    }
  }

  /** Rilascia la vista corrente e i dialoghi aperti. */
  private unmount(): void {
    closeAllDialogs();
    // I dialog nativi dei set sono agganciati al body: vanno chiusi anche se la vista cambia con avanti/indietro.
    document.querySelectorAll<HTMLDialogElement>('dialog.app-dialog').forEach((dialog) => dialog.close());
    const view = this.current;
    this.current = null;
    if (!view) return;
    try {
      view.dispose();
    } catch (error) {
      this.reporter.report(error, 'Router', 'Impossibile chiudere la pagina precedente.');
    }
  }

  /** Inoltra un messaggio del reporter alla vista corrente, o a un avviso di riserva. */
  private notify(message: string): void {
    if (this.current?.notify) {
      this.current.notify(message);
      return;
    }
    if (!this.fallbackNotice || !this.fallbackNotice.isConnected) {
      this.fallbackNotice = document.createElement('p');
      this.fallbackNotice.className = 'app-fallback-notice';
      this.fallbackNotice.setAttribute('aria-live', 'assertive');
      document.body.append(this.fallbackNotice);
    }
    this.fallbackNotice.textContent = message;
  }
}
