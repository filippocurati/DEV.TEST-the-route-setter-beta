import { api } from '../api/client';
import type { ExportJobResult, FileSystemListing, HoldList, JobInfo } from '../api/types';
import { errorText, escapeHtml, required, showMessage } from '../dom';
import { formatNumber } from '../format';
import { describeSize, missingPreviews } from '../holds/review';
import { uploadMissingPreviews } from '../holds/previews';
import { routeHash } from '../router';

/** Ultima destinazione scelta in questo browser. */
const TARGET_KEY = 'holds-splitter:export-target';

/** Esito dell'export letto dal lavoro terminato. */
export function exportResultOf(job: JobInfo | null | undefined): ExportJobResult | null {
  const result = job?.result as Partial<ExportJobResult> | null | undefined;
  return job?.kind === 'export' && job.state === 'completed' && result && Array.isArray(result.exported) ? (result as ExportJobResult) : null;
}

/**
 * Schermata Esporta (§9.1): scelta della cartella di destinazione con la navigazione delle cartelle del server,
 * riepilogo delle prese valide, generazione delle anteprime mancanti, avanzamento, esito con l'avviso di riavvio del
 * backend dell'applicazione principale.
 */
export function showExportScreen(root: HTMLElement, sessionId: string, onJobStarted: () => void): () => void {
  root.innerHTML = `
    <section class="screen narrow" aria-labelledby="export-title">
      <header class="screen-header">
        <div>
          <p class="eyebrow"><a href="${routeHash({ screen: 'sessions' })}">Sessioni</a> ›
            <a href="${routeHash({ screen: 'identify', sessionId })}">Identificazione</a> ›
            <a href="${routeHash({ screen: 'holds', sessionId, holdId: null })}">Prese</a> › Esporta</p>
          <h1 id="export-title" data-title>Esporta</h1>
        </div>
      </header>
      <div class="form">
        <fieldset>
          <legend>Cartella di destinazione</legend>
          <p class="hint">Di solito la cartella <code>holds</code> dell'applicazione principale. Le cartelle <code>Hold&lt;n&gt;</code> vengono
            numerate dopo la più alta già presente; nessuna cartella esistente viene sovrascritta.</p>
          <div class="row">
            <input data-target class="grow" placeholder="C:\\percorso\\holds" spellcheck="false" />
            <button type="button" data-browse>Sfoglia…</button>
          </div>
          <div class="browser" data-browser hidden>
            <div class="browser-path"><button type="button" data-up>↑ Su</button><span data-folder></span>
              <button type="button" data-choose>Usa questa cartella</button></div>
            <ul data-entries></ul>
          </div>
        </fieldset>
        <fieldset>
          <legend>Prese da esportare</legend>
          <div data-summary>Caricamento…</div>
        </fieldset>
        <p class="message" data-message hidden></p>
        <div class="row end">
          <a class="button" href="${routeHash({ screen: 'holds', sessionId, holdId: null })}">Torna alle prese</a>
          <button type="button" class="primary" data-start>Esporta</button>
        </div>
        <section class="card" data-result hidden></section>
      </div>
    </section>`;

  const target = required<HTMLInputElement>(root, '[data-target]');
  const browser = required<HTMLElement>(root, '[data-browser]');
  const folder = required<HTMLElement>(root, '[data-folder]');
  const entries = required<HTMLElement>(root, '[data-entries]');
  const up = required<HTMLButtonElement>(root, '[data-up]');
  const choose = required<HTMLButtonElement>(root, '[data-choose]');
  const summary = required<HTMLElement>(root, '[data-summary]');
  const message = required<HTMLElement>(root, '[data-message]');
  const start = required<HTMLButtonElement>(root, '[data-start]');
  const resultBox = required<HTMLElement>(root, '[data-result]');
  const title = required<HTMLElement>(root, '[data-title]');
  target.value = window.localStorage.getItem(TARGET_KEY) ?? '';

  let listing: FileSystemListing | null = null;
  let holds: HoldList | null = null;
  let running = false;
  let disposed = false;
  let glossy = false;

  async function load(): Promise<void> {
    try {
      const [session, list] = await Promise.all([api.getSession(sessionId), api.holds(sessionId)]);
      if (disposed) return;
      holds = list;
      glossy = session.session.user.hasGlossyHolds;
      title.textContent = `Esporta «${session.session.name}»`;
      renderSummary();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  function renderSummary(): void {
    if (!holds) return;
    const exportable = holds.holds.filter((hold) => hold.exportable);
    const missing = missingPreviews(holds.holds).length;
    const excluded = holds.holds.length - exportable.length;
    const staleZones = glossy ? holds.holds.filter((hold) => hold.zones?.state === 'stale' && hold.status === 'valid') : [];
    const finish = (hold: (typeof exportable)[number]) =>
      glossy ? (hold.zones?.used ? ` · grip e lucido (lucido ${formatNumber(hold.zones.glossyFraction * 100, 0)}%)` : ' · finitura unica') : '';
    summary.innerHTML = `
      <p><strong>${exportable.length}</strong> prese valide da esportare${excluded ? `; ${excluded} escluse (da rivedere, scartate, da ricostruire o con zone da rifare)` : ''}.
      ${missing ? `${missing} senza anteprima: verranno generate prima dell'export.` : ''}</p>
      ${holds.toExtract + holds.toReconstruct > 0 ? `<p class="hint warning">${holds.toExtract + holds.toReconstruct} regioni sono da estrarre o ricostruire: non verranno esportate finché non usi "Conferma e dividi".</p>` : ''}
      ${staleZones.length ? `<p class="hint warning" data-stale-zones>Zone non più valide (presa ricostruita dopo il salvataggio), escluse finché non rifai o rimuovi le zone: ${staleZones.map((hold) => escapeHtml(hold.name)).join(', ')}.</p>` : ''}
      <p class="hint">${glossy ? 'Prese lucide attive: le prese con zone salvate si esportano con due materiali (grip e lucido).' : 'Prese lucide non attive: tutte le prese si esportano con una sola finitura.'}</p>
      <ul class="plain">${exportable.map((hold) => `<li>${escapeHtml(hold.name)} · ${describeSize(hold.sizeMm)}${finish(hold)}${hold.hasPreview ? '' : ' · <em>senza anteprima</em>'}</li>`).join('')}</ul>`;
    start.disabled = running || exportable.length === 0;
  }

  async function browse(path: string | null): Promise<void> {
    try {
      listing = await api.listFolder(path);
      browser.hidden = false;
      folder.textContent = listing.path ?? 'Unità e cartelle';
      up.disabled = !listing.path;
      choose.disabled = !listing.path;
      entries.innerHTML =
        listing.entries
          .filter((entry) => entry.kind !== 'file')
          .map((entry) => `<li><button type="button" class="entry" data-path="${escapeHtml(entry.path)}">📁 ${escapeHtml(entry.name)}</button></li>`)
          .join('') || '<li class="hint">Nessuna sottocartella.</li>';
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  async function runExport(): Promise<void> {
    const path = target.value.trim();
    if (!path) {
      showMessage(message, 'Indica la cartella di destinazione.', 'error');
      return;
    }
    if (!holds) return;
    running = true;
    start.disabled = true;
    resultBox.hidden = true;
    try {
      const missing = missingPreviews(holds.holds);
      if (missing.length > 0) {
        const errors = await uploadMissingPreviews(sessionId, missing, (done, total) => showMessage(message, `Anteprime: ${done} di ${total}…`));
        if (errors.length > 0) {
          showMessage(message, `Alcune anteprime non sono state generate (le prese verranno esportate senza): ${errors.join('; ')}`, 'error');
        }
      }
      window.localStorage.setItem(TARGET_KEY, path);
      const { job } = await api.startExport(sessionId, { targetDirectory: path });
      showMessage(message, 'Export avviato.');
      onJobStarted();
      // Si segue il proprio lavoro: un export breve può finire tra due interrogazioni della barra.
      finish(await waitForJob(job.id));
    } catch (error) {
      running = false;
      start.disabled = false;
      showMessage(message, errorText(error), 'error');
    }
  }

  function showResult(result: ExportJobResult): void {
    resultBox.hidden = false;
    resultBox.innerHTML = `
      <h2>Export completato</h2>
      <p>Cartella: <code>${escapeHtml(result.targetDirectory)}</code></p>
      <ul class="plain" data-exported>${result.exported
        .map(
          (entry) => `<li><strong>Hold${entry.number}</strong> ← ${escapeHtml(entry.name)} · ${formatNumber(entry.triangles)} triangoli${entry.finish === 'zone' ? ` · materiali ${escapeHtml((entry.materials ?? []).map((material) => material.name).join(' e '))}` : ''}${entry.preview ? ` · ${escapeHtml(entry.preview)}` : ''}
          ${entry.warnings.length ? `<br /><span class="hint warning">${escapeHtml(entry.warnings.join('; '))}</span>` : ''}</li>`,
        )
        .join('')}</ul>
      ${result.skipped.length ? `<details><summary>Escluse: ${result.skipped.length}</summary><ul class="plain">${result.skipped.map((text) => `<li>${escapeHtml(text)}</li>`).join('')}</ul></details>` : ''}
      <p class="message" data-kind="info" data-restart>${escapeHtml(result.message)}</p>`;
  }

  root.addEventListener('click', (event) => {
    const target_ = event.target as HTMLElement;
    if (target_.closest('[data-browse]')) {
      void browse(target.value.trim() || null);
    } else if (target_.closest('[data-up]')) {
      void browse(listing?.parent ?? null);
    } else if (target_.closest('[data-choose]') && listing?.path) {
      target.value = listing.path;
      browser.hidden = true;
    } else if (target_.closest('[data-start]')) {
      void runExport();
    } else {
      const entry = target_.closest<HTMLButtonElement>('.entry');
      if (entry?.dataset.path) void browse(entry.dataset.path);
    }
  });

  async function waitForJob(id: string): Promise<JobInfo | null> {
    while (!disposed) {
      const { job } = await api.currentJob();
      if (!job || job.id !== id) return null;
      if (job.state !== 'running') return job;
      await new Promise((resolve) => window.setTimeout(resolve, 500));
    }
    return null;
  }

  function finish(job: JobInfo | null): void {
    if (disposed) return;
    running = false;
    if (!job) {
      showMessage(message, "Lo stato dell'export non è più disponibile: controlla la cartella di destinazione.", 'error');
      void load();
      return;
    }
    const result = exportResultOf(job);
    if (result) {
      showMessage(message, '');
      showResult(result);
    } else {
      showMessage(message, job.state === 'canceled' ? 'Export annullato.' : `Export non riuscito: ${job.error ?? ''}`, 'error');
    }
    void load();
  }

  void load();
  return () => {
    disposed = true;
  };
}
