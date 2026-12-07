import { api } from '../api/client';
import type { SessionSummary } from '../api/types';
import { errorText, escapeHtml, required, showMessage } from '../dom';
import { describeStage, formatDate } from '../format';
import { JOB_FINISHED_EVENT } from '../jobBar';
import { routeHash } from '../router';

/** Schermata Sessioni (§9.1): elenco con nome, data, stato, numero di prese; apri, elimina, nuova. */
export function showSessionsScreen(root: HTMLElement): () => void {
  root.innerHTML = `
    <section class="screen" aria-labelledby="sessions-title">
      <header class="screen-header">
        <div>
          <p class="eyebrow">Holds Splitter</p>
          <h1 id="sessions-title">Sessioni</h1>
        </div>
        <a class="button primary" href="${routeHash({ screen: 'new' })}">Nuova sessione</a>
      </header>
      <p class="message" data-message hidden></p>
      <div class="table-wrap">
        <table class="sessions">
          <thead>
            <tr><th>Nome</th><th>Creata</th><th>Ultima modifica</th><th>Analisi</th><th>Prese</th><th>Sorgente</th><th></th></tr>
          </thead>
          <tbody data-rows><tr><td colspan="7">Caricamento…</td></tr></tbody>
        </table>
      </div>
    </section>`;
  const rows = required<HTMLElement>(root, '[data-rows]');
  const message = required<HTMLElement>(root, '[data-message]');

  async function load(): Promise<void> {
    try {
      render(await api.listSessions());
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  function render(sessions: SessionSummary[]): void {
    if (sessions.length === 0) {
      rows.innerHTML = '<tr><td colspan="7">Nessuna sessione. Creane una nuova.</td></tr>';
      return;
    }
    rows.innerHTML = sessions
      .map((session) => {
        const analysis = session.stages.analysis?.state;
        const holds = session.regions == null ? '—' : session.expectedHolds != null ? `${session.regions} / ${session.expectedHolds} attese` : String(session.regions);
        return `
          <tr>
            <td><a href="${routeHash({ screen: 'identify', sessionId: session.id })}">${escapeHtml(session.name)}</a></td>
            <td>${escapeHtml(formatDate(session.createdAt))}</td>
            <td>${escapeHtml(formatDate(session.updatedAt))}</td>
            <td><span class="stage" data-state="${escapeHtml(analysis ?? 'notRun')}">${escapeHtml(session.busy ? 'in elaborazione' : describeStage(analysis))}</span></td>
            <td>${escapeHtml(holds)}</td>
            <td class="path" title="${escapeHtml(session.sourcePath)}">${escapeHtml(session.sourcePath)}</td>
            <td class="actions">
              <a class="button" href="${routeHash({ screen: 'identify', sessionId: session.id })}">Apri</a>
              <button type="button" class="danger" data-delete="${escapeHtml(session.id)}" data-name="${escapeHtml(session.name)}" ${session.busy ? 'disabled' : ''}>Elimina</button>
            </td>
          </tr>`;
      })
      .join('');
  }

  rows.addEventListener('click', async (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-delete]');
    if (!button) {
      return;
    }
    const name = button.dataset.name ?? '';
    if (!window.confirm(`Eliminare la sessione «${name}»? Viene cancellata solo la sua cartella; il file GLB sorgente non viene toccato.`)) {
      return;
    }
    try {
      await api.deleteSession(button.dataset.delete ?? '');
      showMessage(message, `Sessione «${name}» eliminata.`);
      await load();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  });

  const onJob = () => void load();
  window.addEventListener(JOB_FINISHED_EVENT, onJob);
  void load();
  return () => window.removeEventListener(JOB_FINISHED_EVENT, onJob);
}
