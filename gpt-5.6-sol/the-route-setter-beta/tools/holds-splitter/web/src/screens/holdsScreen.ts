import { api } from '../api/client';
import type { HoldDetail, HoldList, HoldStatus, HoldSummary, JobInfo, LocalCorrection, SessionDetail } from '../api/types';
import { errorText, escapeHtml, required, showMessage } from '../dom';
import { formatNumber } from '../format';
import {
  FILTERS,
  addCorrection,
  countByFilter,
  cssColor,
  describeCorrection,
  describeSize,
  describeStatus,
  filterHolds,
  isPending,
  qualityIndicators,
  removeCorrection,
  settingsPatch,
  type HoldFilter,
} from '../holds/review';
import { uploadMissingPreviews, uploadPreview } from '../holds/previews';
import { HoldViewer, applyColorMode, loadHoldModel, type ColorMode } from '../holds/viewer';
import { JOB_FINISHED_EVENT, JOB_UPDATED_EVENT } from '../jobBar';
import { routeHash } from '../router';

/** Strumento del clic sul modello. */
type PickTool = 'none' | 'fill' | 'smooth';

/** Filtro scelto, conservato tra una schermata e l'altra. */
let rememberedFilter: HoldFilter = 'all';

/**
 * Schermata Prese (§9.1): griglia con miniatura, misure, stato e indicatori di qualità, filtro per stato; dettaglio con
 * visualizzatore 3D (colori di scansione, colore finale, parti ricostruite), misure e metriche, nome e stato, ritocco
 * parametrico, correzioni locali indicate con un clic sul modello, ricostruzione, ritorno all'identificazione.
 */
export function showHoldsScreen(root: HTMLElement, sessionId: string, holdId: number | null, onJobStarted: () => void): () => void {
  const identifyHash = routeHash({ screen: 'identify', sessionId });
  root.innerHTML = `
    <section class="holds">
      <header class="screen-header compact">
        <div>
          <p class="eyebrow"><a href="${routeHash({ screen: 'sessions' })}">Sessioni</a> ›
            <a href="${identifyHash}">Identificazione</a> › Prese</p>
          <h1 data-title>Prese</h1>
        </div>
        <div class="row">
          <a class="button" href="${identifyHash}" data-back>← Torna all'identificazione</a>
          <button type="button" data-action="extract" hidden>Conferma e dividi</button>
          <button type="button" data-action="previews">Genera anteprime mancanti</button>
          <a class="button primary" href="${routeHash({ screen: 'export', sessionId })}" data-export>Esporta…</a>
        </div>
      </header>
      <p class="message" data-message hidden></p>
      <div class="toolbar" role="toolbar" aria-label="Filtro per stato">
        <div class="group" data-filters></div>
        <span class="hint" data-summary></span>
      </div>
      <div class="holds-body" data-body>
        <div class="hold-grid" data-grid></div>
        <aside class="hold-detail" data-detail hidden></aside>
      </div>
    </section>`;

  const message = required<HTMLElement>(root, '[data-message]');
  const title = required<HTMLElement>(root, '[data-title]');
  const filtersBox = required<HTMLElement>(root, '[data-filters]');
  const summaryBox = required<HTMLElement>(root, '[data-summary]');
  const grid = required<HTMLElement>(root, '[data-grid]');
  const detailBox = required<HTMLElement>(root, '[data-detail]');
  const extractButton = required<HTMLButtonElement>(root, '[data-action="extract"]');
  const previewsButton = required<HTMLButtonElement>(root, '[data-action="previews"]');

  let session: SessionDetail | null = null;
  let list: HoldList | null = null;
  let filter: HoldFilter = rememberedFilter;
  let busy = false;
  let disposed = false;
  let generating = false;

  // Stato del dettaglio.
  let viewer: HoldViewer | null = null;
  let detail: HoldDetail | null = null;
  let loadedVersion = '';
  let mode: ColorMode = 'scan';
  let tool: PickTool = 'none';
  let corrections: LocalCorrection[] = [];

  async function load(): Promise<void> {
    try {
      const [sessionDetail, holds] = await Promise.all([api.getSession(sessionId), api.holds(sessionId)]);
      if (disposed) return;
      session = sessionDetail;
      list = holds;
      busy = sessionDetail.busy;
      title.textContent = `Prese di «${sessionDetail.session.name}»`;
      renderGrid();
      if (holdId != null) await loadDetail();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  function renderGrid(): void {
    if (!list) return;
    const counts = countByFilter(list.holds);
    filtersBox.innerHTML = FILTERS.map(
      (item) => `<button type="button" data-filter="${item.value}" aria-pressed="${item.value === filter}">${item.label} (${counts[item.value]})</button>`,
    ).join('');
    const pending = list.toExtract + list.toReconstruct;
    extractButton.hidden = pending === 0;
    extractButton.disabled = busy;
    extractButton.textContent = `Conferma e dividi (${pending} da estrarre o ricostruire)`;
    previewsButton.disabled = busy || generating;
    summaryBox.textContent = `${list.holds.length} prese · ${list.exportable} esportabili`;
    const shown = filterHolds(list.holds, filter);
    grid.innerHTML =
      shown
        .map((hold) => {
          const indicators = qualityIndicators(hold)
            .map((item) => `<li data-level="${item.level}">${escapeHtml(item.text)}</li>`)
            .join('');
          const thumb = hold.hasPreview
            ? `<img alt="" loading="lazy" src="${api.holdPreviewUrl(sessionId, hold.id, hold.version)}" />`
            : `<span class="thumb-swatch" style="background:${cssColor(hold.finalColorSrgb ?? hold.scanColorSrgb)}"></span>`;
          return `<a class="hold-card${hold.id === holdId ? ' selected' : ''}" href="${routeHash({ screen: 'holds', sessionId, holdId: hold.id })}" data-hold="${hold.id}" data-status="${escapeHtml(hold.status ?? 'none')}">
            <span class="thumb">${thumb}</span>
            <span class="hold-name">${escapeHtml(hold.name)}</span>
            <span class="hold-size">${describeSize(hold.sizeMm)}</span>
            <span class="status-badge" data-status="${escapeHtml(isPending(hold) && hold.hasReconstruction ? 'pending' : hold.status ?? 'none')}">${escapeHtml(describeStatus(hold))}</span>
            <ul class="indicators">${indicators}</ul>
          </a>`;
        })
        .join('') || '<p class="hint">Nessuna presa con questo filtro. Se non hai ancora diviso le regioni, usa "Conferma e dividi" nell\'identificazione.</p>';
  }

  async function loadDetail(): Promise<void> {
    if (holdId == null) return;
    try {
      detail = await api.hold(sessionId, holdId);
    } catch (error) {
      detailBox.hidden = false;
      detailBox.innerHTML = `<p class="message" data-kind="error">${escapeHtml(errorText(error))}</p>`;
      return;
    }
    if (disposed) return;
    const hold = detail.hold;
    detailBox.hidden = false;
    if (!hold) {
      detailBox.innerHTML = `<p class="message" data-kind="error">La regione di questa presa è stata eliminata o divisa: la presa non è più esportabile.</p>
        <a class="button" href="${identifyHash}">Torna all'identificazione</a>`;
      return;
    }
    corrections = hold.settings?.corrections.map((item) => ({ ...item, center: [...item.center] })) ?? [];
    renderDetail(hold);
    if (hold.hasReconstruction && hold.upToDate) {
      await showModel(hold);
    }
  }

  function renderDetail(hold: HoldSummary): void {
    const settings = hold.settings;
    const metrics = detail?.metrics as Record<string, unknown> | null | undefined;
    const statusValue = hold.statusSetByUser ? hold.status ?? 'auto' : 'auto';
    const statusOption = (value: HoldStatus | 'auto', label: string) =>
      `<option value="${value}" ${statusValue === value ? 'selected' : ''}>${label}</option>`;
    const elapsed = hold.lastReconstruction?.durationSeconds;
    detailBox.innerHTML = `
      <div class="detail-head">
        <h2>${escapeHtml(hold.name)} <small class="hint">(regione ${hold.id})</small></h2>
        <a class="icon-button" href="${routeHash({ screen: 'holds', sessionId, holdId: null })}" aria-label="Chiudi il dettaglio">×</a>
      </div>
      ${hold.upToDate ? '' : '<p class="message" data-kind="error">La regione è cambiata dopo l\'estrazione: usa "Conferma e dividi" per estrarla e ricostruirla di nuovo.</p>'}
      ${hold.pendingChanges ? '<p class="hint warning">Ci sono ritocchi non ancora applicati: premi "Ricostruisci".</p>' : ''}
      <div class="viewer-box">
        <div class="hold-viewer" data-viewer>${hold.hasReconstruction ? '' : '<p class="hint">Presa non ancora ricostruita.</p>'}</div>
        <div class="row">
          <label class="inline"><input type="radio" name="color-mode" value="scan" ${mode === 'scan' ? 'checked' : ''} /> Colori di scansione</label>
          <label class="inline"><input type="radio" name="color-mode" value="final" ${mode === 'final' ? 'checked' : ''} /> Colore finale</label>
          <label class="inline"><input type="radio" name="color-mode" value="reconstructed" ${mode === 'reconstructed' ? 'checked' : ''} /> Parti ricostruite</label>
          <button type="button" data-detail-action="fit">Adatta</button>
        </div>
        <p class="hint" data-pick-hint></p>
      </div>
      <section class="card">
        <h3>Misure e metriche</h3>
        <dl class="metrics">
          <dt>Ingombro</dt><dd>${describeSize(hold.sizeMm)}</dd>
          <dt>Triangoli</dt><dd>${hold.triangles != null ? formatNumber(hold.triangles) : '—'}</dd>
          <dt>Volume</dt><dd>${hold.volumeMm3 != null ? `${formatNumber(hold.volumeMm3 / 1000, 1)} cm³` : '—'}</dd>
          <dt>Superficie ricostruita</dt><dd>${hold.reconstructedAreaRatio != null ? `${formatNumber(hold.reconstructedAreaRatio * 100, 1)}%` : '—'}</dd>
          <dt>Controlli</dt><dd>${hold.hasReconstruction ? (hold.failedChecks.length ? `non superati: ${escapeHtml(hold.failedChecks.join(', '))}` : 'superati') : '—'}</dd>
          <dt>Celle senza dati</dt><dd>${formatNumber(hold.noDataFraction * 100, 1)}%</dd>
          <dt>Bordo del pannello</dt><dd>${hold.touchesBorder ? 'la tocca' : 'non la tocca'}</dd>
          <dt>Bordi aperti della scansione</dt><dd>${hold.openBoundaries ? `${hold.openBoundaries.count} (perimetro max ${formatNumber(hold.openBoundaries.maxPerimeterMm, 1)} mm)` : '—'}</dd>
          <dt>Colore</dt><dd><span class="swatch" style="background:${cssColor(hold.scanColorSrgb)}"></span> scansione
            <span class="swatch" style="background:${cssColor(hold.finalColorSrgb)}"></span> finale</dd>
          <dt>Mesh grezza</dt><dd>${formatNumber(detail?.rawVertices ?? 0)} vertici, ${formatNumber(detail?.rawTriangles ?? 0)} triangoli</dd>
          <dt>Ultima ricostruzione</dt><dd>${elapsed != null ? `${formatNumber(elapsed, 1)} s` : '—'}${hold.lastReconstruction?.peakMemoryMb != null ? `, picco ${formatNumber(hold.lastReconstruction.peakMemoryMb, 0)} MB` : metrics?.peakMemoryMb != null ? `, picco ${formatNumber(Number(metrics.peakMemoryMb), 0)} MB` : ''}</dd>
        </dl>
        ${hold.statusReasons.length ? `<ul class="notices">${hold.statusReasons.map((text) => `<li data-level="warning">${escapeHtml(text)}</li>`).join('')}</ul>` : ''}
        ${hold.warnings.length ? `<ul class="notices">${hold.warnings.map((text) => `<li data-level="warning">${escapeHtml(text)}</li>`).join('')}</ul>` : ''}
      </section>
      <section class="card">
        <h3>Nome e stato</h3>
        <div class="row">
          <label class="grow">Nome <input data-field="name" maxlength="100" value="${escapeHtml(hold.name)}" /></label>
          <label>Stato
            <select data-field="status">
              ${statusOption('auto', `automatico (${hold.autoStatus ? describeStatus({ ...hold, status: hold.autoStatus }) : '—'})`)}
              ${statusOption('valid', 'valida')}
              ${statusOption('toReview', 'da rivedere')}
              ${statusOption('discarded', 'scartata')}
            </select>
          </label>
        </div>
      </section>
      <section class="card">
        <h3>Ritocco</h3>
        <div class="row">
          <label>Altezza del taglio (mm) <input data-setting="cutHeightMm" inputmode="decimal" value="${settings ? formatNumber(settings.cutHeightMm, 1) : ''}" /></label>
          <label>Levigatura (iterazioni) <input data-setting="smoothingIterations" inputmode="numeric" value="${settings?.smoothingIterations ?? ''}" /></label>
          <label>Triangoli <input data-setting="targetTriangles" inputmode="numeric" value="${settings?.targetTriangles ?? ''}" /></label>
        </div>
        <h4>Correzioni locali</h4>
        <div class="row" role="group" aria-label="Correzione con un clic sul modello">
          <button type="button" data-tool="none" aria-pressed="${tool === 'none'}">Ruota la vista</button>
          <button type="button" data-tool="fill" aria-pressed="${tool === 'fill'}">Riempi qui</button>
          <button type="button" data-tool="smooth" aria-pressed="${tool === 'smooth'}">Liscia qui</button>
          <label>Raggio (mm) <input data-field="radius" inputmode="decimal" value="5" size="5" /></label>
        </div>
        <ol class="corrections" data-corrections></ol>
        <div class="row end">
          <button type="button" class="primary" data-detail-action="rebuild">Ricostruisci</button>
        </div>
        <p class="hint">I parametri e le correzioni si salvano subito; "Ricostruisci" li applica. Per correggere il contorno della presa torna
          all'<a href="${identifyHash}">identificazione</a>: alla nuova "conferma e dividi" verranno estratte di nuovo solo le regioni cambiate.</p>
      </section>`;
    renderCorrections();
    updateBusy();
  }

  function renderCorrections(): void {
    const box = detailBox.querySelector<HTMLElement>('[data-corrections]');
    if (box) {
      box.innerHTML =
        corrections
          .map((item, index) => `<li>${escapeHtml(describeCorrection(item))} <button type="button" class="icon-button" data-remove="${index}" aria-label="Togli">×</button></li>`)
          .join('') || '<li class="hint">Nessuna correzione.</li>';
    }
    viewer?.setCorrections(corrections);
    const hint = detailBox.querySelector<HTMLElement>('[data-pick-hint]');
    if (hint) {
      hint.textContent =
        tool === 'none'
          ? 'Trascina per ruotare, rotella per lo zoom, tasto destro per spostare.'
          : `Clic sul modello per ${tool === 'fill' ? 'riempire' : 'lisciare'} in quel punto (raggio indicato a destra).`;
    }
  }

  async function showModel(hold: HoldSummary): Promise<void> {
    const container = detailBox.querySelector<HTMLElement>('[data-viewer]');
    if (!container) return;
    try {
      const model = await loadHoldModel(api.holdModelUrl(sessionId, hold.id, hold.version));
      if (disposed || !container.isConnected) return;
      viewer?.dispose();
      viewer = new HoldViewer(container);
      viewer.onPick = (point) => void onPick(point);
      applyColorMode(model, mode, hold.finalColorLinear);
      viewer.show(model);
      viewer.setCorrections(corrections);
      loadedVersion = hold.version;
      if (!hold.hasPreview && !busy) {
        // Anteprima della ricostruzione attuale: serve alla miniatura e all'export.
        await uploadPreview(sessionId, hold, model);
        applyColorMode(model, mode, hold.finalColorLinear);
        viewer.requestRender();
        list = await api.holds(sessionId);
        renderGrid();
      }
    } catch (error) {
      showMessage(message, `Visualizzatore: ${errorText(error)}`, 'error');
    }
  }

  async function onPick(point: [number, number, number] | null): Promise<void> {
    if (tool === 'none' || holdId == null || busy) return;
    const radius = detailBox.querySelector<HTMLInputElement>('[data-field="radius"]')?.value ?? '';
    const built = addCorrection(corrections, tool, point, radius);
    if (!built.ok) {
      showMessage(message, built.error, 'error');
      return;
    }
    await saveCorrections(built.body);
  }

  async function saveCorrections(next: LocalCorrection[]): Promise<void> {
    if (holdId == null) return;
    try {
      const summary = await api.patchHold(sessionId, holdId, { corrections: next });
      corrections = next;
      showMessage(message, 'Correzioni salvate: premi "Ricostruisci" per applicarle.');
      if (summary) updateSummary(summary);
      renderCorrections();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  function updateSummary(summary: HoldSummary): void {
    if (!list) return;
    list = { ...list, holds: list.holds.map((item) => (item.id === summary.id ? summary : item)) };
    if (detail) detail = { ...detail, hold: summary };
    renderGrid();
  }

  async function saveField(patch: Parameters<typeof api.patchHold>[2]): Promise<void> {
    if (holdId == null) return;
    try {
      const summary = await api.patchHold(sessionId, holdId, patch);
      if (summary) {
        updateSummary(summary);
        const heading = detailBox.querySelector('h2');
        if (heading && patch.name) heading.firstChild!.textContent = `${summary.name} `;
      }
      showMessage(message, 'Salvato.');
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  async function rebuild(): Promise<void> {
    const hold = detail?.hold;
    if (holdId == null || !hold?.settings) return;
    const read = (name: string) => detailBox.querySelector<HTMLInputElement>(`[data-setting="${name}"]`)?.value ?? '';
    const built = settingsPatch(
      { cutHeightMm: read('cutHeightMm'), smoothingIterations: read('smoothingIterations'), targetTriangles: read('targetTriangles') },
      hold.settings,
    );
    if (!built.ok) {
      showMessage(message, built.error, 'error');
      return;
    }
    try {
      if (Object.keys(built.body).length > 0) {
        await api.patchHold(sessionId, holdId, built.body);
      }
      await api.rebuild(sessionId, holdId);
      busy = true;
      updateBusy();
      showMessage(message, `Ricostruzione di «${hold.name}» avviata.`);
      onJobStarted();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  async function extract(): Promise<void> {
    try {
      await api.extract(sessionId);
      busy = true;
      renderGrid();
      updateBusy();
      showMessage(message, 'Estrazione e ricostruzione avviate.');
      onJobStarted();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  async function generatePreviews(): Promise<void> {
    if (!list) return;
    const missing = list.holds.filter((hold) => hold.hasReconstruction && hold.upToDate && !hold.hasPreview);
    if (missing.length === 0) {
      showMessage(message, 'Tutte le prese ricostruite hanno già l\'anteprima.');
      return;
    }
    generating = true;
    renderGrid();
    const errors = await uploadMissingPreviews(sessionId, missing, (done, total) => showMessage(message, `Anteprime: ${done} di ${total}…`));
    generating = false;
    showMessage(message, errors.length ? `Anteprime non generate: ${errors.join('; ')}` : `Anteprime generate: ${missing.length}.`, errors.length ? 'error' : 'info');
    list = await api.holds(sessionId);
    renderGrid();
  }

  function updateBusy(): void {
    for (const element of detailBox.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>('input:not([name="color-mode"]), select, button[data-detail-action="rebuild"], button[data-remove]')) {
      element.disabled = busy;
    }
    extractButton.disabled = busy;
    previewsButton.disabled = busy || generating;
  }

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const filterButton = target.closest<HTMLButtonElement>('[data-filter]');
    if (filterButton) {
      filter = filterButton.dataset.filter as HoldFilter;
      rememberedFilter = filter;
      renderGrid();
      return;
    }
    const toolButton = target.closest<HTMLButtonElement>('[data-tool]');
    if (toolButton) {
      tool = toolButton.dataset.tool as PickTool;
      for (const button of detailBox.querySelectorAll<HTMLButtonElement>('[data-tool]')) {
        button.setAttribute('aria-pressed', String(button === toolButton));
      }
      renderCorrections();
      return;
    }
    const remove = target.closest<HTMLButtonElement>('[data-remove]');
    if (remove) {
      void saveCorrections(removeCorrection(corrections, Number(remove.dataset.remove)));
      return;
    }
    const action = target.closest<HTMLButtonElement>('[data-action], [data-detail-action]');
    switch (action?.dataset.action ?? action?.dataset.detailAction) {
      case 'extract':
        void extract();
        break;
      case 'previews':
        void generatePreviews();
        break;
      case 'fit':
        viewer?.fit();
        break;
      case 'rebuild':
        void rebuild();
        break;
    }
  });

  root.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (target instanceof HTMLInputElement && target.name === 'color-mode') {
      mode = target.value as ColorMode;
      const model = viewer?.loaded;
      if (model) {
        applyColorMode(model, mode, detail?.hold?.finalColorLinear);
        viewer!.requestRender();
      }
      return;
    }
    if (target.dataset.field === 'name') {
      const name = target.value.trim();
      if (name.length > 0) void saveField({ name });
      return;
    }
    if (target.dataset.field === 'status') {
      void saveField({ status: target.value as HoldStatus | 'auto' });
    }
  });

  const onJobFinished = (event: Event) => {
    const job = (event as CustomEvent<JobInfo>).detail;
    if (job?.sessionId !== sessionId) return;
    busy = false;
    if (job.state === 'failed') showMessage(message, `Lavoro non riuscito: ${job.error ?? ''}`, 'error');
    else if (job.state === 'completed') showMessage(message, `${job.description}: completato.`);
    void load();
  };
  const onJobUpdated = (event: Event) => {
    const job = (event as CustomEvent<JobInfo | null>).detail;
    const running = Boolean(job && job.state === 'running' && job.sessionId === sessionId);
    if (running !== busy) {
      busy = running;
      renderGrid();
      updateBusy();
    }
  };
  window.addEventListener(JOB_FINISHED_EVENT, onJobFinished);
  window.addEventListener(JOB_UPDATED_EVENT, onJobUpdated);

  void load();
  return () => {
    disposed = true;
    window.removeEventListener(JOB_FINISHED_EVENT, onJobFinished);
    window.removeEventListener(JOB_UPDATED_EVENT, onJobUpdated);
    viewer?.dispose();
    void loadedVersion;
    void session;
  };
}
