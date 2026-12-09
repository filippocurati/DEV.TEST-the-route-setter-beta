import { api } from './api/client';
import type { JobInfo } from './api/types';
import { required } from './dom';
import { describeJob } from './format';
import { describeHealth } from './health';

/** Evento emesso su <code>window</code> quando un lavoro termina: <code>detail</code> è il lavoro. */
export const JOB_FINISHED_EVENT = 'holds-splitter:job-finished';

/** Evento emesso su <code>window</code> a ogni aggiornamento del lavoro: <code>detail</code> è il lavoro o null. */
export const JOB_UPDATED_EVENT = 'holds-splitter:job-updated';

/** Intervallo di interrogazione dello stato del lavoro (§9.2: circa un secondo). */
const POLL_MS = 1000;

/**
 * Decide se un aggiornamento segna la fine di un lavoro: lo stesso lavoro prima in corso ora non lo è più,
 * oppure un lavoro nuovo già terminato tra due interrogazioni.
 */
export function finishedBetween(previous: JobInfo | null, current: JobInfo | null): boolean {
  if (!current || current.state === 'running') {
    return false;
  }
  if (!previous) {
    return false;
  }
  return previous.id !== current.id || previous.state === 'running';
}

/**
 * Barra del lavoro in corso, presente in ogni schermata (§9.1): descrizione, avanzamento, annullamento.
 * Interroga il server una volta al secondo.
 */
export class JobBar {
  private last: JobInfo | null = null;
  private dismissedId: string | null = null;
  private announcedId: string | null = null;
  private expecting = false;
  private timer: number | undefined;
  private readonly text: HTMLElement;
  private readonly bar: HTMLProgressElement;
  private readonly cancel: HTMLButtonElement;
  private readonly close: HTMLButtonElement;

  constructor(private readonly root: HTMLElement) {
    root.innerHTML = `
      <div class="job-content">
        <span class="job-text" data-job-text></span>
        <progress max="1" value="0" data-job-progress></progress>
        <button type="button" data-job-cancel>Annulla lavoro</button>
        <button type="button" class="icon-button" data-job-close aria-label="Nascondi">×</button>
      </div>`;
    this.text = required(root, '[data-job-text]');
    this.bar = required(root, '[data-job-progress]');
    this.cancel = required(root, '[data-job-cancel]');
    this.close = required(root, '[data-job-close]');
    this.cancel.addEventListener('click', () => void this.requestCancel());
    this.close.addEventListener('click', () => {
      this.dismissedId = this.last?.id ?? null;
      this.render();
    });
    root.hidden = true;
  }

  /** Lavoro noto più recente. */
  get current(): JobInfo | null {
    return this.last;
  }

  /** Avvia l'interrogazione periodica. */
  start(): void {
    void this.poll();
  }

  /**
   * Aggiorna subito, ad esempio dopo aver avviato un lavoro: se il lavoro è già finito (lavori brevi, o primo lavoro
   * dall'avvio del server) la fine viene comunque annunciata.
   */
  async refresh(): Promise<void> {
    this.expecting = true;
    window.clearTimeout(this.timer);
    await this.poll();
  }

  private async poll(): Promise<void> {
    try {
      const { job } = await api.currentJob();
      const previous = this.last;
      this.last = job ?? null;
      if (job && job.state === 'running') {
        this.dismissedId = null;
      }
      this.render();
      window.dispatchEvent(new CustomEvent(JOB_UPDATED_EVENT, { detail: this.last }));
      const finished = finishedBetween(previous, this.last) || (this.expecting && previous === null && this.last !== null && this.last.state !== 'running');
      if (this.last && this.last.state === 'running') {
        this.expecting = false;
      }
      if (finished && this.last && this.last.id !== this.announcedId) {
        this.expecting = false;
        this.announcedId = this.last.id;
        window.dispatchEvent(new CustomEvent(JOB_FINISHED_EVENT, { detail: this.last }));
      }
    } catch {
      this.text.textContent = describeHealth(null);
      this.root.hidden = false;
    } finally {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => void this.poll(), POLL_MS);
    }
  }

  private async requestCancel(): Promise<void> {
    this.cancel.disabled = true;
    try {
      await api.cancelJob();
    } catch {
      // Il lavoro può essere terminato nel frattempo: lo stato arriva con la prossima interrogazione.
    }
    await this.refresh();
  }

  private render(): void {
    const job = this.last;
    if (!job || job.id === this.dismissedId) {
      this.root.hidden = true;
      return;
    }
    this.root.hidden = false;
    this.root.dataset.state = job.state;
    this.text.textContent = describeJob(job);
    this.bar.value = job.fraction;
    this.bar.hidden = job.state !== 'running';
    this.cancel.hidden = job.state !== 'running';
    this.cancel.disabled = job.cancelRequested;
    this.close.hidden = job.state === 'running';
  }
}
