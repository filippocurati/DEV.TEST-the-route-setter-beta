/**
 * Finestra modale comune ai modali della presa ("Riporta dalla foto", "Leviga", "Gomma"): titolo, riga di stato (con
 * le messe a punto in attesa di "Rigenera la presa"), corpo con l'area di lavoro (visualizzatore 3D, foto) e il
 * pannello dei comandi, messaggi leggibili (testo del server), caricamento. Esc e × chiudono, con conferma se ci sono
 * modifiche non salvate; il fuoco resta dentro la finestra e torna dove era alla chiusura.
 */
import { escapeHtml } from '../dom';

/** Testo delle messe a punto in attesa, ad esempio "2 modifiche in attesa di «Rigenera la presa»". */
export function pendingRebuildText(count: number): string {
  if (count <= 0) return 'Nessuna messa a punto in attesa di «Rigenera la presa».';
  return count === 1 ? '1 modifica in attesa di «Rigenera la presa».' : `${count} modifiche in attesa di «Rigenera la presa».`;
}

/** Decide la chiusura: vero se si può chiudere (niente modifiche, oppure l'utente conferma di abbandonarle). */
export function mayClose(unsaved: string | null, confirm: (message: string) => boolean): boolean {
  if (!unsaved) return true;
  return confirm(`${unsaved}\n\nChiudere senza salvare? Le modifiche andranno perse.`);
}

/** Indice del prossimo elemento che riceve il fuoco con Tab (Maiusc+Tab all'indietro), circolare. */
export function nextFocusIndex(current: number, count: number, backwards: boolean): number {
  if (count <= 0) return -1;
  if (current < 0) return backwards ? count - 1 : 0;
  return (current + (backwards ? count - 1 : 1)) % count;
}

export interface ModalOptions {
  title: string;
  /** Classe in più (es. "modal-photo") per gli stili del singolo modale. */
  className?: string;
  /** Descrizione delle modifiche non salvate, oppure null: se c'è, la chiusura chiede conferma. */
  unsaved?: () => string | null;
  /** Dopo la chiusura. */
  onClose?: () => void;
}

/** Vero se il tasto arriva a un campo di testo (Ctrl+Z e simili restano al campo). */
export function typingInField(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !['checkbox', 'radio', 'range', 'button'].includes((target as HTMLInputElement).type)) || target.isContentEditable;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let openCount = 0;

/** Vero se è aperto un modale (le schermate sotto ignorano le loro scorciatoie). */
export function modalOpen(): boolean {
  return openCount > 0;
}

/** Finestra modale grande quasi quanto la finestra del browser. */
export class Modal {
  readonly backdrop: HTMLElement;
  readonly dialog: HTMLElement;
  /** Area di lavoro (visualizzatori). */
  readonly stage: HTMLElement;
  /** Pannello dei comandi. */
  readonly side: HTMLElement;
  /** Riga sotto il titolo: messe a punto in attesa, avvisi generali. */
  readonly status: HTMLElement;
  private readonly message: HTMLElement;
  private readonly loading: HTMLElement;
  private readonly opener: Element | null;
  private closed = false;
  private readonly cleanups: (() => void)[] = [];
  /** Scorciatoie del singolo modale (Esc e Tab li gestisce la finestra). */
  onShortcut: ((event: KeyboardEvent) => void) | null = null;

  constructor(private readonly options: ModalOptions) {
    this.opener = document.activeElement;
    const id = `modal-title-${Math.random().toString(36).slice(2, 8)}`;
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'modal-backdrop';
    this.backdrop.innerHTML = `
      <div class="modal ${escapeHtml(options.className ?? '')}" role="dialog" aria-modal="true" aria-labelledby="${id}">
        <header class="modal-head">
          <h2 id="${id}">${escapeHtml(options.title)}</h2>
          <div class="modal-status" data-modal-status aria-live="polite"></div>
          <button type="button" class="icon-button modal-close" data-modal-close aria-label="Chiudi (Esc)" title="Chiudi (Esc)">×</button>
        </header>
        <p class="message modal-message" data-modal-message hidden></p>
        <div class="modal-body">
          <div class="modal-stage" data-modal-stage></div>
          <aside class="modal-side" data-modal-side></aside>
        </div>
        <div class="modal-loading" data-modal-loading hidden><span></span></div>
      </div>`;
    document.body.append(this.backdrop);
    openCount++;
    this.dialog = this.backdrop.querySelector<HTMLElement>('.modal')!;
    this.stage = this.backdrop.querySelector<HTMLElement>('[data-modal-stage]')!;
    this.side = this.backdrop.querySelector<HTMLElement>('[data-modal-side]')!;
    this.status = this.backdrop.querySelector<HTMLElement>('[data-modal-status]')!;
    this.message = this.backdrop.querySelector<HTMLElement>('[data-modal-message]')!;
    this.loading = this.backdrop.querySelector<HTMLElement>('[data-modal-loading]')!;
    this.backdrop.querySelector('[data-modal-close]')!.addEventListener('click', () => this.close());
    // Tasti ascoltati sul documento (il fuoco può essere sul corpo della pagina dopo un clic sul modello 3D); le
    // scorciatoie della schermata sotto (es. Ctrl+Z delle zone) non devono reagire mentre il modale è aperto.
    const onDocumentKey = (event: KeyboardEvent) => {
      if (this.closed) return;
      this.onKey(event);
      event.stopPropagation();
    };
    document.addEventListener('keydown', onDocumentKey);
    this.cleanups.push(() => document.removeEventListener('keydown', onDocumentKey));
    document.body.classList.add('modal-is-open');
    // Ricarica o chiusura della pagina con modifiche non salvate: il browser chiede conferma.
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (this.options.unsaved?.()) event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    this.cleanups.push(() => window.removeEventListener('beforeunload', onBeforeUnload));
    window.setTimeout(() => this.dialog.querySelector<HTMLElement>('[data-modal-close]')?.focus(), 0);
  }

  /** Registra una funzione da chiamare alla chiusura (risorse, ascoltatori). */
  onDispose(cleanup: () => void): void {
    this.cleanups.push(cleanup);
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /** Messaggio in alto (informazione o errore); vuoto lo nasconde. */
  setMessage(text: string, kind: 'info' | 'error' = 'info'): void {
    this.message.textContent = text;
    this.message.dataset.kind = kind;
    this.message.hidden = text.length === 0;
  }

  /** Velo di caricamento con un testo; null lo toglie. */
  setLoading(text: string | null): void {
    this.loading.hidden = text === null;
    this.loading.querySelector('span')!.textContent = text ?? '';
  }

  /** Chiude (con conferma se ci sono modifiche non salvate, salvo <code>force</code>). Vero se chiuso. */
  close(force = false): boolean {
    if (this.closed) return true;
    if (!force && !mayClose(this.options.unsaved?.() ?? null, (text) => window.confirm(text))) return false;
    this.closed = true;
    for (const cleanup of this.cleanups.splice(0)) {
      try {
        cleanup();
      } catch {
        // Una risorsa già liberata non deve impedire la chiusura.
      }
    }
    this.backdrop.remove();
    openCount = Math.max(0, openCount - 1);
    if (openCount === 0) document.body.classList.remove('modal-is-open');
    if (this.opener instanceof HTMLElement && this.opener.isConnected) this.opener.focus();
    this.options.onClose?.();
    return true;
  }

  private onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.key !== 'Tab') {
      this.onShortcut?.(event);
      return;
    }
    const focusable = Array.from(this.dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((element) => element.offsetParent !== null || element === document.activeElement);
    if (focusable.length === 0) return;
    const index = focusable.indexOf(document.activeElement as HTMLElement);
    // Il fuoco gira solo agli estremi: dentro la finestra si lascia il comportamento normale del browser.
    if (index === -1 || (event.shiftKey && index === 0) || (!event.shiftKey && index === focusable.length - 1)) {
      event.preventDefault();
      focusable[nextFocusIndex(index, focusable.length, event.shiftKey)].focus();
    }
  }
}
