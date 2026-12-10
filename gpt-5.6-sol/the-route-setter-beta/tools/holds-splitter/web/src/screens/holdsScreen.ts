import { api } from '../api/client';
import type { HoldDetail, HoldList, HoldStatus, HoldSummary, JobInfo, LocalCorrection, SessionDetail, ZonesInfo } from '../api/types';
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
  parseDecimal,
  previewKey,
  qualityIndicators,
  removeCorrection,
  settingsPatch,
  type HoldFilter,
} from '../holds/review';
import { appearanceFromInfo, uploadMissingPreviews, uploadPreview } from '../holds/previews';
import {
  HoldViewer,
  applyColorMode,
  loadHoldModel,
  paintZoneColors,
  zoneData,
  type ColorMode,
  type TriangleHit,
  type ZoneAppearance,
} from '../holds/viewer';
import {
  BASE_EPSILON_M,
  DEFAULT_BRUSH_RADIUS_MM,
  DEFAULT_FILL_TOLERANCE,
  GLOSSY,
  GRIP,
  MAX_GLOSSY_SMOOTHING,
  ZoneEditor,
  brushTriangles,
  describeFractions,
  describeProposal,
  floodFill,
  labelsFromReconstructed,
  parseSmoothing,
  type SmoothingStrength,
  zoneFractions,
  zoneMaterials,
  zoneMeanColors,
  type ZoneLabel,
} from '../holds/zones';
import { JOB_FINISHED_EVENT, JOB_UPDATED_EVENT } from '../jobBar';
import { routeHash } from '../router';

/** Strumento del clic sul modello. */
type PickTool = 'none' | 'fill' | 'smooth';

/** Strumento delle zone. */
type ZoneTool = 'rotate' | 'fill' | 'brush';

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
          <label class="inline" title="Si può cambiare in qualsiasi momento senza rifare l'elaborazione: le zone salvate restano su disco.">
            <input type="checkbox" data-glossy-toggle /> Prese lucide (zone grip e lucido)</label>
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
  const glossyToggle = required<HTMLInputElement>(root, '[data-glossy-toggle]');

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

  // Stato delle zone del dettaglio.
  let zonesInfo: ZonesInfo | null = null;
  let editor: ZoneEditor | null = null;
  let zoneTool: ZoneTool = 'rotate';
  let paintValue: ZoneLabel = GLOSSY;
  let brushRadiusMm = DEFAULT_BRUSH_RADIUS_MM;
  let fillTolerance = DEFAULT_FILL_TOLERANCE;
  let proposalApplied = false;
  let zoneNote = '';
  /** Passate di levigatura della zona lucida: valore nel campo e valore salvato con le zone. */
  let smoothing = 0;
  let savedSmoothing = 0;
  /** Intensità della levigatura: valore scelto e valore salvato. */
  let strength: SmoothingStrength = 'normale';
  let savedStrength: SmoothingStrength = 'normale';

  const glossyEnabled = () => Boolean(session?.session.user.hasGlossyHolds);
  const zonesDirty = () => Boolean(editor && (editor.dirty || smoothing !== savedSmoothing || strength !== savedStrength));
  /** Vero se il visualizzatore mostra la forma levigata (colore finale o zone, con levigatura). */
  const smoothedShown = () => (mode === 'final' || mode === 'zones') && (currentAppearance()?.smoothing ?? 0) > 0;

  async function load(): Promise<void> {
    try {
      const [sessionDetail, holds] = await Promise.all([api.getSession(sessionId), api.holds(sessionId)]);
      if (disposed) return;
      session = sessionDetail;
      list = holds;
      busy = sessionDetail.busy;
      glossyToggle.checked = sessionDetail.session.user.hasGlossyHolds;
      if (!glossyEnabled() && mode === 'zones') mode = 'scan';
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
          const zoneIndicators =
            glossyEnabled() && hold.zones?.state === 'stale'
              ? [{ level: 'warning', text: 'Zone da rifare: esclusa dall\'export' }]
              : glossyEnabled() && hold.zones?.used
                ? [{ level: 'info', text: `Zone: lucido ${formatNumber(hold.zones.glossyFraction * 100, 0)}%` }]
                : [];
          const indicators = [...qualityIndicators(hold), ...zoneIndicators]
            .map((item) => `<li data-level="${item.level}">${escapeHtml(item.text)}</li>`)
            .join('');
          const thumb = hold.hasPreview
            ? `<img alt="" loading="lazy" src="${api.holdPreviewUrl(sessionId, hold.id, previewKey(hold))}" />`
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
    zonesInfo = null;
    editor = null;
    proposalApplied = false;
    zoneNote = '';
    smoothing = 0;
    savedSmoothing = 0;
    strength = 'normale';
    savedStrength = 'normale';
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
          ${glossyEnabled() && hold.hasReconstruction ? `<label class="inline"><input type="radio" name="color-mode" value="zones" ${mode === 'zones' ? 'checked' : ''} /> Zone</label>` : ''}
          <button type="button" data-detail-action="fit">Adatta</button>
        </div>
        <p class="hint" data-pick-hint></p>
      </div>
      ${glossyEnabled() && hold.hasReconstruction && hold.upToDate ? zonesCardHtml() : ''}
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
      const zoneName = paintValue === GLOSSY ? 'lucido' : 'grip';
      hint.textContent =
        glossyEnabled() && zoneTool === 'fill'
          ? `Zone: clic sul modello per riempire di ${zoneName} l'area fino agli spigoli vivi o ai salti di colore. Ctrl+Z annulla.`
          : glossyEnabled() && zoneTool === 'brush'
            ? `Zone: trascina con il tasto sinistro per dipingere di ${zoneName}; tasto destro per ruotare. Ctrl+Z annulla.`
            : tool === 'none'
              ? 'Trascina per ruotare, rotella per lo zoom, tasto destro per spostare.'
              : `Clic sul modello per ${tool === 'fill' ? 'riempire' : 'lisciare'} in quel punto (raggio indicato a destra).`;
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Zone grip e lucido (§6.9)

  function zonesCardHtml(): string {
    const tolerance = formatNumber(fillTolerance, 1);
    return `
      <section class="card" data-zones-card>
        <h3>Zone grip e lucido</h3>
        <p class="hint" data-zones-status>Caricamento delle zone…</p>
        <div class="row">
          <button type="button" data-zone-action="propose">Proponi zone</button>
          <button type="button" data-zone-action="from-reconstructed"
            title="Lucido i triangoli ricostruiti (dove la scansione mancava), grip gli altri e la base; modifica annullabile da rifinire con pennello e riempimento.">Lucido dove manca la scansione</button>
          <span class="hint" data-zones-proposal></span>
        </div>
        <div class="row" role="group" aria-label="Strumento delle zone">
          <button type="button" data-zone-tool="rotate" aria-pressed="${zoneTool === 'rotate'}">Ruota la vista</button>
          <button type="button" data-zone-tool="fill" aria-pressed="${zoneTool === 'fill'}">Riempi</button>
          <button type="button" data-zone-tool="brush" aria-pressed="${zoneTool === 'brush'}">Pennello</button>
          <label class="inline"><input type="radio" name="zone-value" value="1" ${paintValue === GLOSSY ? 'checked' : ''} /> lucido</label>
          <label class="inline"><input type="radio" name="zone-value" value="0" ${paintValue === GRIP ? 'checked' : ''} /> grip</label>
        </div>
        <div class="row">
          <label>Raggio del pennello (mm) <input data-zone-field="radius" inputmode="decimal" size="5" value="${formatNumber(brushRadiusMm, 1)}" /></label>
          <label>Tolleranza di colore del riempimento (ΔE) <input data-zone-field="tolerance" inputmode="decimal" size="5" value="${tolerance}" /></label>
        </div>
        <div class="row">
          <button type="button" data-zone-action="all-grip">Tutta grip</button>
          <button type="button" data-zone-action="all-glossy">Tutta lucida</button>
          <button type="button" data-zone-action="swap">Inverti le zone</button>
          <button type="button" data-zone-action="undo" title="Ctrl+Z">Annulla</button>
        </div>
        <div class="row">
          <label title="Toglie la ruvidità della zona lucida senza rifare la ricostruzione: si salva con le zone e vale per anteprima ed export.">Levigatura della zona lucida (passate, 0–${MAX_GLOSSY_SMOOTHING})
            <input data-zone-field="smoothing" inputmode="numeric" size="4" value="${smoothing}" /></label>
          <label title="Normale: toglie la ruvidità fine e conserva il volume. Forte: appiattisce anche le ondulazioni larghe, ma arrotonda gli spigoli e sgonfia le parti bombate.">Intensità
            <select data-zone-field="strength">
              <option value="normale" ${strength === 'normale' ? 'selected' : ''}>normale (conserva il volume)</option>
              <option value="forte" ${strength === 'forte' ? 'selected' : ''}>forte (appiattisce, arrotonda)</option>
            </select></label>
        </div>
        <div class="row end">
          <button type="button" data-zone-action="delete">Rimuovi le zone</button>
          <button type="button" data-zone-action="discard">Scarta le modifiche</button>
          <button type="button" class="primary" data-zone-action="save">Salva le zone</button>
        </div>
        <p class="hint">Il riempimento si ferma agli spigoli vivi (oltre 25° tra le facce) e ai salti di colore oltre la tolleranza.
          Con il pennello il tasto sinistro dipinge, il destro ruota la vista. Le zone usano la ricostruzione attuale:
          una nuova ricostruzione le rende non più valide. La levigatura muove solo i vertici interni alla zona lucida
          (confine, grip e base restano fermi) e si vede in "Colore finale" e "Zone"; scansione e parti ricostruite
          mostrano la forma della ricostruzione.</p>
      </section>`;
  }

  /** Zone da mostrare nel colore finale e nella modalità "zone": modifiche non salvate comprese. */
  function currentAppearance(): ZoneAppearance | null {
    if (!glossyEnabled() || !editor) return null;
    const model = viewer?.loaded;
    if (!editor.dirty) {
      const saved = appearanceFromInfo(zonesInfo);
      if (saved) return { ...saved, smoothing, strength };
      if (mode !== 'zones') return null;
    }
    const state = model ? zoneData(model) : null;
    if (!state) return null;
    const labels = editor.labels;
    const means = state.colors ? zoneMeanColors(state.index, labels, state.colors, 3, state.reconstructed) : [null, null];
    return { labels, materials: zoneMaterials(labels, means, detail?.hold?.finalColorLinear ?? [0.5, 0.5, 0.5]), smoothing, strength };
  }

  function applyMode(): void {
    const model = viewer?.loaded;
    if (!model) return;
    applyColorMode(model, mode, detail?.hold?.finalColorLinear, currentAppearance());
    viewer!.requestRender();
  }

  function setMode(next: ColorMode): void {
    mode = next;
    for (const radio of detailBox.querySelectorAll<HTMLInputElement>('input[name="color-mode"]')) radio.checked = radio.value === mode;
    applyMode();
  }

  async function loadZones(hold: HoldSummary): Promise<void> {
    const model = viewer?.loaded;
    if (!glossyEnabled() || !model || !detailBox.querySelector('[data-zones-card]')) return;
    try {
      zonesInfo = await api.zones(sessionId, hold.id);
    } catch (error) {
      zoneNote = `Zone non lette: ${errorText(error)}`;
      renderZonesStatus();
      return;
    }
    const state = zoneData(model);
    if (!state || state.data.triangleCount !== zonesInfo.triangleCount) {
      zoneNote = 'Il modello del visualizzatore non corrisponde alla ricostruzione: ricarica la pagina.';
      editor = null;
    } else {
      editor = new ZoneEditor(zonesInfo.labels ?? new Array<number>(state.data.triangleCount).fill(GRIP));
    }
    const valid = zonesInfo.state === 'valid';
    setSmoothing(valid ? zonesInfo.glossySmoothingIterations ?? 0 : 0, valid ? zonesInfo.glossySmoothingStrength ?? 'normale' : 'normale', true);
    proposalApplied = false;
    renderZonesStatus();
    applyMode();
  }

  function renderZonesStatus(): void {
    const box = detailBox.querySelector<HTMLElement>('[data-zones-status]');
    if (!box) return;
    const lines: string[] = [];
    if (zonesInfo?.state === 'stale') {
      lines.push(
        '<strong class="warning">La presa è stata ricostruita dopo il salvataggio delle zone: le zone salvate non valgono più.</strong> ' +
          'Finché non le rifai (o le rimuovi) la presa è esclusa dall\'export.',
      );
    } else if (zonesInfo?.state === 'valid') {
      lines.push(`Zone salvate (${zonesInfo.source === 'proposta' ? 'proposta automatica' : 'modificate a mano'}).`);
    } else if (zonesInfo) {
      lines.push('Nessuna zona salvata: la presa si esporta con una sola finitura (grip).');
    }
    if (editor) {
      const state = viewer?.loaded ? zoneData(viewer.loaded) : null;
      if (state) lines.push(`Quote d'area: ${describeFractions(zoneFractions(editor.labels, state.data.areas))}.`);
      if (smoothing > 0 || savedSmoothing > 0) {
        const changed = smoothing !== savedSmoothing || strength !== savedStrength;
        lines.push(`Levigatura della zona lucida: ${smoothing} passate, ${strength}${changed ? ` (salvata: ${savedSmoothing} passate, ${savedStrength})` : ''}.`);
      }
      if (zonesDirty()) lines.push('<strong>Modifiche non salvate.</strong>');
    }
    if (zoneNote) lines.push(escapeHtml(zoneNote));
    box.innerHTML = lines.join(' ');
    const undo = detailBox.querySelector<HTMLButtonElement>('[data-zone-action="undo"]');
    if (undo) undo.disabled = busy || !editor || editor.undoDepth === 0;
    for (const name of ['save', 'discard']) {
      const button = detailBox.querySelector<HTMLButtonElement>(`[data-zone-action="${name}"]`);
      if (button) button.disabled = busy || !editor || !zonesDirty();
    }
    const remove = detailBox.querySelector<HTMLButtonElement>('[data-zone-action="delete"]');
    if (remove) remove.disabled = busy || !zonesInfo || zonesInfo.state === 'none';
  }

  /**
   * Dopo una modifica delle etichette. Con <code>triangles</code> nella modalità "zone" ridipinge solo quelli (durante un
   * tratto di pennello sempre; altrimenti solo senza levigatura, perché la forma levigata dipende dalle etichette).
   */
  function afterEdit(triangles?: Iterable<number>, inStroke = false): void {
    const model = viewer?.loaded;
    if (!model || !editor) return;
    if (mode === 'zones' && triangles && (inStroke || smoothing === 0)) {
      paintZoneColors(model, editor.labels, triangles);
      viewer!.requestRender();
    } else {
      applyMode();
    }
    renderZonesStatus();
  }

  /** Imposta le passate di levigatura (con <code>saved</code> anche il valore salvato) e aggiorna il campo. */
  function setSmoothing(value: number, intensity: SmoothingStrength = strength, saved = false): void {
    smoothing = value;
    strength = intensity;
    if (saved) {
      savedSmoothing = value;
      savedStrength = intensity;
    }
    const field = detailBox.querySelector<HTMLInputElement>('[data-zone-field="smoothing"]');
    if (field) field.value = String(value);
    const select = detailBox.querySelector<HTMLSelectElement>('[data-zone-field="strength"]');
    if (select) select.value = intensity;
  }

  function selectZoneTool(next: ZoneTool): void {
    zoneTool = next;
    for (const button of detailBox.querySelectorAll<HTMLButtonElement>('[data-zone-tool]')) {
      button.setAttribute('aria-pressed', String(button.dataset.zoneTool === next));
    }
    if (next !== 'rotate') {
      // Gli strumenti delle zone lavorano nella modalità "zone"; le correzioni locali restano ferme.
      tool = 'none';
      for (const button of detailBox.querySelectorAll<HTMLButtonElement>('[data-tool]')) button.setAttribute('aria-pressed', String(button.dataset.tool === 'none'));
      if (mode !== 'zones') setMode('zones');
    }
    viewer?.setPaintMode(next === 'brush');
    renderCorrections();
  }

  function onZonePick(hit: TriangleHit | null): void {
    if (zoneTool !== 'fill' || mode !== 'zones' || !editor || busy || !hit) return;
    const state = zoneData(viewer!.loaded!);
    if (!state) return;
    const triangles = floodFill(state.data, hit.triangle, { toleranceDeltaE: fillTolerance });
    proposalApplied = false;
    editor.paint(triangles, paintValue);
    afterEdit(triangles);
  }

  function onZoneStroke(phase: 'start' | 'move' | 'end', hit: TriangleHit | null): void {
    if (zoneTool !== 'brush' || mode !== 'zones' || !editor || busy) return;
    if (phase === 'start') editor.beginStroke();
    if (phase === 'end') {
      editor.endStroke();
      // Con la levigatura la forma segue le nuove etichette alla fine del tratto.
      if (smoothing > 0) applyMode();
      renderZonesStatus();
      return;
    }
    if (!hit) return;
    const state = zoneData(viewer!.loaded!);
    if (!state) return;
    const triangles = brushTriangles(state.data, hit.triangle, hit.point, brushRadiusMm / 1000);
    proposalApplied = false;
    editor.paint(triangles, paintValue);
    afterEdit(triangles, true);
  }

  async function zoneAction(action: string): Promise<void> {
    const hold = detail?.hold;
    if (!hold || holdId == null || busy) return;
    const model = viewer?.loaded;
    try {
      switch (action) {
        case 'propose': {
          const response = await api.proposeZones(sessionId, holdId);
          const note = detailBox.querySelector<HTMLElement>('[data-zones-proposal]');
          const proposal = response.proposal;
          // Il messaggio del server riporta già la separazione quando la proposta c'è o quando è la separazione a mancare.
          if (note) note.textContent = describeProposal(proposal);
          if (zonesInfo && response.reconFingerprint !== zonesInfo.reconFingerprint) {
            showMessage(message, 'La presa è stata ricostruita: ricarica il dettaglio prima di usare la proposta.', 'error');
            return;
          }
          if (proposal.proposed && proposal.labels && editor) {
            editor.replaceAll(proposal.labels);
            proposalApplied = true;
            setMode('zones');
            renderZonesStatus();
            showMessage(message, 'Proposta applicata (non ancora salvata): correggila se serve e premi "Salva le zone".');
          } else {
            showMessage(message, `Nessuna proposta: ${proposal.message}`);
          }
          return;
        }
        case 'from-reconstructed': {
          const state = model ? zoneData(model) : null;
          if (!editor || !state) return;
          if (!state.reconstructed) {
            showMessage(message, 'Il modello non indica quali parti sono ricostruite: rifai la ricostruzione della presa.', 'error');
            return;
          }
          const labels = labelsFromReconstructed(state.positions, state.index, state.reconstructed, state.data.adjacency, BASE_EPSILON_M);
          if (!labels.includes(GLOSSY)) {
            showMessage(message, 'Nessuna parte ricostruita fuori dalla base: la scansione copre tutta la presa.');
            return;
          }
          editor.replaceAll(labels);
          proposalApplied = false;
          setMode('zones');
          renderZonesStatus();
          showMessage(
            message,
            `Lucido dove manca la scansione (${describeFractions(zoneFractions(labels, state.data.areas))}), non ancora salvato: rifinisci con pennello e riempimento, poi "Salva le zone".`,
          );
          return;
        }
        case 'all-grip':
        case 'all-glossy':
          if (!editor) return;
          proposalApplied = false;
          editor.assignAll(action === 'all-glossy' ? GLOSSY : GRIP);
          afterEdit();
          return;
        case 'swap':
          if (!editor) return;
          editor.swap();
          afterEdit();
          return;
        case 'undo':
          undoZones();
          return;
        case 'discard':
          if (!editor) return;
          editor.discard();
          setSmoothing(savedSmoothing, savedStrength);
          proposalApplied = false;
          afterEdit();
          return;
        case 'save': {
          if (!editor || !zonesInfo?.reconFingerprint) return;
          // Solo la levigatura cambiata: l'origine delle etichette resta quella salvata.
          const source =
            !editor.dirty && zonesInfo.state === 'valid' && zonesInfo.source
              ? zonesInfo.source
              : proposalApplied && editor.undoDepth === 1
                ? 'proposta'
                : 'manuale';
          zonesInfo = await api.saveZones(sessionId, holdId, {
            reconFingerprint: zonesInfo.reconFingerprint,
            labels: Array.from(editor.labels),
            source,
            glossySmoothingIterations: smoothing,
            glossySmoothingStrength: strength,
          });
          editor.markSaved(zonesInfo.labels ?? editor.labels);
          setSmoothing(zonesInfo.glossySmoothingIterations ?? 0, zonesInfo.glossySmoothingStrength ?? 'normale', true);
          proposalApplied = false;
          zoneNote = '';
          await refreshAfterZonesChange(hold, model ?? undefined);
          showMessage(message, 'Zone salvate; anteprima rigenerata.');
          return;
        }
        case 'delete': {
          if (!window.confirm('Rimuovere le zone salvate di questa presa? Si esporterà con una sola finitura.')) return;
          zonesInfo = await api.deleteZones(sessionId, holdId);
          editor?.markSaved(new Array<number>(editor.labels.length).fill(GRIP));
          setSmoothing(0, 'normale', true);
          proposalApplied = false;
          await refreshAfterZonesChange(hold, model ?? undefined);
          showMessage(message, 'Zone rimosse; anteprima rigenerata.');
          return;
        }
      }
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  /** Dopo il salvataggio o la rimozione delle zone: anteprima rigenerata come l'export, griglia aggiornata. */
  async function refreshAfterZonesChange(hold: HoldSummary, model?: Parameters<typeof uploadPreview>[2]): Promise<void> {
    renderZonesStatus();
    if (model) {
      await uploadPreview(sessionId, hold, model, appearanceFromInfo(zonesInfo));
      applyMode();
    }
    list = await api.holds(sessionId);
    const summary = list.holds.find((item) => item.id === hold.id);
    if (summary && detail) detail = { ...detail, hold: summary };
    renderGrid();
  }

  function undoZones(): void {
    if (!editor || !editor.undo()) return;
    if (editor.undoDepth === 0) proposalApplied = false;
    afterEdit();
  }

  async function toggleGlossy(enabled: boolean): Promise<void> {
    if (!enabled && zonesDirty() && !window.confirm('Ci sono zone non salvate: disattivando le prese lucide andranno perse. Continuare?')) {
      glossyToggle.checked = true;
      return;
    }
    try {
      session = await api.patchSession(sessionId, { hasGlossyHolds: enabled });
      showMessage(
        message,
        enabled
          ? 'Prese lucide attive: le zone salvate tornano in uso. Le anteprime delle prese con zone vanno rigenerate.'
          : 'Prese lucide disattivate: le zone restano su disco ma anteprime ed export usano una sola finitura.',
      );
      if (!enabled && mode === 'zones') mode = 'scan';
      if (!enabled) selectZoneTool('rotate');
      list = await api.holds(sessionId);
      renderGrid();
      if (holdId != null) await loadDetail();
    } catch (error) {
      glossyToggle.checked = !enabled;
      showMessage(message, errorText(error), 'error');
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
      viewer.onTrianglePick = onZonePick;
      viewer.onStroke = onZoneStroke;
      viewer.setPaintMode(glossyEnabled() && zoneTool === 'brush');
      viewer.show(model);
      if (mode === 'zones' && !glossyEnabled()) mode = 'scan';
      applyMode();
      viewer.setCorrections(corrections);
      loadedVersion = hold.version;
      await loadZones(hold);
      if (!hold.hasPreview && !busy) {
        // Anteprima della ricostruzione attuale (con le zone salvate, se usate): serve alla miniatura e all'export.
        await uploadPreview(sessionId, hold, model, glossyEnabled() ? appearanceFromInfo(zonesInfo) : null);
        applyMode();
        list = await api.holds(sessionId);
        renderGrid();
      }
    } catch (error) {
      showMessage(message, `Visualizzatore: ${errorText(error)}`, 'error');
    }
  }

  async function onPick(point: [number, number, number] | null): Promise<void> {
    if (tool === 'none' || holdId == null || busy) return;
    if (smoothedShown()) {
      // Le correzioni locali si riferiscono alla forma di recon.ply, non a quella levigata.
      showMessage(message, 'Le correzioni locali si indicano sulla forma della ricostruzione: passa a "Colori di scansione" e ripeti il clic.', 'error');
      return;
    }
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
    for (const element of detailBox.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>(
      'input:not([name="color-mode"]), select, button[data-detail-action="rebuild"], button[data-remove], button[data-zone-action]',
    )) {
      element.disabled = busy;
    }
    renderZonesStatus();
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
      if (tool !== 'none' && zoneTool !== 'rotate') selectZoneTool('rotate');
      // Le correzioni locali si riferiscono alla forma di recon.ply: niente forma levigata mentre si indicano.
      if (tool !== 'none' && smoothedShown()) setMode('scan');
      renderCorrections();
      return;
    }
    const zoneToolButton = target.closest<HTMLButtonElement>('[data-zone-tool]');
    if (zoneToolButton) {
      selectZoneTool(zoneToolButton.dataset.zoneTool as ZoneTool);
      return;
    }
    const zoneButton = target.closest<HTMLButtonElement>('[data-zone-action]');
    if (zoneButton) {
      void zoneAction(zoneButton.dataset.zoneAction ?? '');
      return;
    }
    // Uscita con zone non salvate: chiede conferma prima di cambiare presa o schermata.
    const link = target.closest<HTMLAnchorElement>('a[href]');
    if (link && zonesDirty() && !window.confirm('Ci sono zone non salvate per questa presa. Abbandonare le modifiche?')) {
      event.preventDefault();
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
      setMode(target.value as ColorMode);
      return;
    }
    if (target === glossyToggle) {
      void toggleGlossy(glossyToggle.checked);
      return;
    }
    if (target instanceof HTMLInputElement && target.name === 'zone-value') {
      paintValue = target.value === '1' ? GLOSSY : GRIP;
      renderCorrections();
      return;
    }
    if (target.dataset.zoneField === 'smoothing' || target.dataset.zoneField === 'strength') {
      const value = target.dataset.zoneField === 'strength' ? smoothing : parseSmoothing(target.value);
      if (value == null) {
        showMessage(message, `Levigatura della zona lucida: indica un numero intero di passate tra 0 e ${MAX_GLOSSY_SMOOTHING}.`, 'error');
        target.value = String(smoothing);
        return;
      }
      setSmoothing(value, target.dataset.zoneField === 'strength' ? (target.value === 'forte' ? 'forte' : 'normale') : strength);
      // Anteprima dal vivo nel colore finale (o nella modalità "zone", se è quella in uso); le correzioni locali si
      // fermano perché si indicano sulla forma della ricostruzione.
      if (value > 0 && tool !== 'none') {
        tool = 'none';
        for (const button of detailBox.querySelectorAll<HTMLButtonElement>('[data-tool]')) button.setAttribute('aria-pressed', String(button.dataset.tool === 'none'));
      }
      if (mode !== 'final' && mode !== 'zones') setMode('final');
      else applyMode();
      renderZonesStatus();
      renderCorrections();
      return;
    }
    if (target.dataset.zoneField) {
      const value = parseDecimal(target.value);
      const field = target.dataset.zoneField;
      const [min, max] = field === 'radius' ? [0.5, 50] : [0.5, 100];
      if (value == null || Number.isNaN(value) || value < min || value > max) {
        showMessage(message, `${field === 'radius' ? 'Raggio' : 'Tolleranza'}: indica un numero tra ${formatNumber(min, 1)} e ${formatNumber(max, 0)}.`, 'error');
        return;
      }
      if (field === 'radius') brushRadiusMm = value;
      else fillTolerance = value;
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
  const onKeyDown = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z' || !editor || !glossyEnabled()) return;
    const element = event.target as HTMLElement | null;
    if (element && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.tagName === 'SELECT')) return;
    event.preventDefault();
    undoZones();
  };
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (zonesDirty()) event.preventDefault();
  };
  window.addEventListener(JOB_FINISHED_EVENT, onJobFinished);
  window.addEventListener(JOB_UPDATED_EVENT, onJobUpdated);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('beforeunload', onBeforeUnload);

  void load();
  return () => {
    disposed = true;
    window.removeEventListener(JOB_FINISHED_EVENT, onJobFinished);
    window.removeEventListener(JOB_UPDATED_EVENT, onJobUpdated);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('beforeunload', onBeforeUnload);
    viewer?.dispose();
    void loadedVersion;
    void session;
  };
}
