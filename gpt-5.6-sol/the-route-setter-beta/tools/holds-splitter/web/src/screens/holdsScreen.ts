import { api } from '../api/client';
import type { HoldAppearance, HoldDetail, HoldList, HoldStatus, HoldSummary, JobInfo, LocalCorrection, SessionDetail, ZonesInfo } from '../api/types';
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
import {
  GLOSSY_FILL_ISLANDS,
  GLOSSY_FILL_LIMITS,
  GLOSSY_FILL_SURFACES,
  PANELS,
  afterRebuildTodo,
  defaultOpenPanels,
  describeGlossyFill,
  describeShapeProgress,
  exportStatus,
  glossyFillModeOptions,
  glossyFillPatch,
  glossyFillValues,
  rebuildConfirmation,
  shapeState,
  zoneProposals,
  type PanelId,
} from '../holds/refine';
import { appearanceFromInfo, mergeAppearance, needsServerAppearance, uploadMissingPreviews, uploadPreview } from '../holds/previews';
import { savedHoldShape, type HoldShape } from '../holds/smoothingService';
import {
  HoldViewer,
  applyColorMode,
  loadHoldModel,
  paintZoneColors,
  setBaseShape,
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
  hasFlaggedVertex,
  labelsFromFilled,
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
import { modalOpen, type Modal } from '../ui/modal';
import { openEraserModal } from './eraserModal';
import type { ChangeKind, HoldModalContext } from './holdModals';
import { openPhotoModal } from './photoModal';
import { openSmoothModal } from './smoothModal';

/** Strumento del clic sul modello. */
type PickTool = 'none' | 'fill';

/** Strumento delle zone. */
type ZoneTool = 'rotate' | 'fill' | 'brush';

/** Filtro scelto, conservato tra una schermata e l'altra. */
let rememberedFilter: HoldFilter = 'all';

/** Pannelli aperti o chiusi dall'utente, conservati tra una presa e l'altra (vincono sui predefiniti). */
const rememberedPanels = new Map<PanelId, boolean>();

/** Rigenerazione avviata da questa schermata: serve a mostrare l'esito e cosa rifare quando il lavoro finisce. */
interface RebuildRequest {
  holdId: number;
  zonesWereValid: boolean;
}

/**
 * Schermata Prese (§9.1): griglia con miniatura, misure, stato e indicatori di qualità, filtro per stato; dettaglio con
 * la barra della forma (messe a punto da applicare, "Rigenera la presa", "Annulla le modifiche", avanzamento ed esito),
 * il visualizzatore 3D e i pannelli per competenza: 1. Presa (nome, stato, misure, indicatori), 2. Forma (parametri,
 * zona lucida come superficie tesa e correzioni locali: richiedono la rigenerazione), 3. Finitura (zone grip e lucido e
 * levigatura della zona lucida: si applicano subito), 4. Anteprima ed export.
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
          <label class="inline" title="Si può cambiare in qualsiasi momento senza rifare l'elaborazione: le zone salvate restano su disco. È anche il predefinito della zona lucida come superficie tesa: le prese che lo seguono risultano da rigenerare.">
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
  /** Lavoro in corso sulla sessione (per l'avanzamento nella barra della forma). */
  let runningJob: JobInfo | null = null;
  /** Rigenerazione avviata da qui e non ancora conclusa. */
  let rebuildRequest: RebuildRequest | null = null;
  /** Esito dell'ultima rigenerazione di questa presa, mostrato nella barra della forma. */
  let rebuildOutcome: { kind: 'info' | 'error'; text: string; todo: string[] } | null = null;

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

  // Levigatura della presa e colori dalla foto della presa mostrata, modale aperto.
  /** Forma levigata della presa (si applica subito, come l'export); null = forma di recon.ply. */
  let holdShape: HoldShape | null = null;
  /** Aspetto finale del server (colori dalla foto), se la presa ha riporti di colore. */
  let photoLook: HoldAppearance | null = null;
  let activeModal: Modal | null = null;

  const glossyEnabled = () => Boolean(session?.session.user.hasGlossyHolds);
  const zonesDirty = () => Boolean(editor && (editor.dirty || smoothing !== savedSmoothing || strength !== savedStrength));
  /** Vero se il visualizzatore mostra la forma levigata (colore finale o zone, con levigatura). */
  const smoothedShown = () => (mode === 'final' || mode === 'zones') && ((currentAppearance()?.smoothing ?? 0) > 0 || Boolean(holdShape?.positionsM));
  const part = (selector: string) => detailBox.querySelector<HTMLElement>(selector);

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

  /** Pannello richiudibile: aperto come l'ultima scelta dell'utente o, la prima volta, secondo lo stato della presa. */
  function panelHtml(id: PanelId, open: Set<PanelId>, body: string): string {
    const spec = PANELS.find((item) => item.id === id)!;
    const isOpen = rememberedPanels.get(id) ?? open.has(id);
    return `
      <details class="panel" data-panel="${id}" data-effect="${spec.effect}" ${isOpen ? 'open' : ''}>
        <summary><span class="panel-title">${escapeHtml(spec.title)}</span><span class="effect-chip" data-effect="${spec.effect}">${escapeHtml(spec.badge)}</span></summary>
        <p class="hint panel-help">${escapeHtml(spec.help)}</p>
        ${body}
      </details>`;
  }

  function renderDetail(hold: HoldSummary): void {
    const open = defaultOpenPanels(hold, glossyEnabled());
    if (rebuildOutcome?.todo.some((item) => item.includes('Finitura'))) open.add('finish');
    detailBox.innerHTML = `
      <div class="detail-head">
        <h2><span data-hold-name>${escapeHtml(hold.name)}</span> <small class="hint">(regione ${hold.id})</small></h2>
        <a class="icon-button" href="${routeHash({ screen: 'holds', sessionId, holdId: null })}" aria-label="Chiudi il dettaglio">×</a>
      </div>
      <section class="shape-bar" data-shape-bar aria-live="polite"></section>
      <div class="viewer-box">
        <div class="hold-viewer" data-viewer>${hold.hasReconstruction ? '' : '<p class="hint">Presa non ancora ricostruita.</p>'}</div>
        <div class="row">
          <label class="inline"><input type="radio" name="color-mode" value="scan" ${mode === 'scan' ? 'checked' : ''} /> Colori di scansione</label>
          <label class="inline"><input type="radio" name="color-mode" value="final" ${mode === 'final' ? 'checked' : ''} /> Colore finale</label>
          <label class="inline" title="Arancio: superficie inventata dal riempimento. Verde acqua: zona lucida resa superficie tesa. Grigio: misurata."><input type="radio" name="color-mode" value="reconstructed" ${mode === 'reconstructed' ? 'checked' : ''} /> Parti ricostruite</label>
          ${glossyEnabled() && hold.hasReconstruction ? `<label class="inline"><input type="radio" name="color-mode" value="zones" ${mode === 'zones' ? 'checked' : ''} /> Zone</label>` : ''}
          <button type="button" data-detail-action="fit">Adatta</button>
        </div>
        <p class="hint" data-pick-hint></p>
      </div>
      <section class="hold-tools" data-hold-tools aria-label="Strumenti sul modello"></section>
      ${panelHtml('hold', open, '<div data-hold-body></div>')}
      ${panelHtml('shape', open, shapeBodyHtml(hold))}
      ${panelHtml('finish', open, finishBodyHtml(hold))}
      ${panelHtml('output', open, '<div data-output-body></div>')}`;
    renderShapeBar(hold);
    renderTools(hold);
    renderHoldBody(hold);
    renderOutputBody(hold);
    renderCorrections();
    updateBusy();
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Strumenti sul modello: "Leviga", "Gomma", "Riporta dalla foto" (modali)

  /**
   * Riga dei tre strumenti sotto il visualizzatore: lavorano sul modello 3D e toccano sia la forma (messe a punto, con
   * "Rigenera la presa") sia l'aspetto (subito), quindi stanno fuori dai pannelli "Forma" e "Finitura". Ogni pulsante
   * riporta lo stato attuale in breve.
   */
  function renderTools(hold: HoldSummary): void {
    const box = part('[data-hold-tools]');
    if (!box) return;
    const ready = hold.hasReconstruction && hold.upToDate;
    const reason = ready ? '' : hold.hasReconstruction ? 'La presa va prima ricostruita di nuovo (regione cambiata).' : 'Presa non ancora ricostruita.';
    const level = hold.shapeSmoothing?.level ?? 0;
    const smoothParts = [
      level > 0 ? `presa ${level} (~${formatNumber(hold.shapeSmoothing!.scaleMm, hold.shapeSmoothing!.scaleMm < 10 ? 1 : 0)} mm)` : 'presa spenta',
      hold.settings?.smoothingIterations ? `ricostruzione ${hold.settings.smoothingIterations}` : '',
      hold.zones?.used && hold.zones.glossySmoothingIterations ? `zona lucida ${hold.zones.glossySmoothingIterations}` : '',
    ].filter(Boolean);
    const strokes = hold.eraserStrokes ?? 0;
    const transfers = hold.photoTransfers;
    const transferCount = transfers ? transfers.zones + transfers.colors + transfers.shapes : 0;
    const transferAlert = transfers && (transfers.staleColors.length > 0 || transfers.toReapply.length > 0);
    box.innerHTML = `
      <div class="tool-buttons">
        <button type="button" data-open-modal="smooth" ${ready ? '' : 'disabled'} title="${escapeHtml(reason || 'Levigatura della presa (subito), della ricostruzione e "liscia qui" (con Rigenera), della zona lucida (subito).')}">
          <strong>Leviga…</strong><span>${escapeHtml(smoothParts.join(' · '))}</span></button>
        <button type="button" data-open-modal="eraser" ${ready ? '' : 'disabled'} title="${escapeHtml(reason || 'Cancella parti della scansione dipingendo sul modello (con Rigenera).')}">
          <strong>Gomma…</strong><span>${strokes ? `${strokes} tratti` : 'nessun tratto'}</span></button>
        <button type="button" data-open-modal="photo" ${ready ? '' : 'disabled'} data-alert="${transferAlert ? 'true' : 'false'}" title="${escapeHtml(reason || 'Zone, colori e forme tracciati sulle foto del pannello; gestione delle foto.')}">
          <strong>Riporta dalla foto…</strong><span>${transferCount ? `${transferCount} riporti${transferAlert ? ' · da riapplicare' : ''}` : 'nessun riporto'}</span></button>
      </div>
      ${level > 0 && mode !== 'final' && mode !== 'zones' ? '<p class="hint">La levigatura della presa si vede in "Colore finale" (come nell\'anteprima e nell\'export).</p>' : ''}`;
  }

  /** Contesto dei modali della presa mostrata. */
  function modalContext(hold: HoldSummary): HoldModalContext {
    return {
      sessionId,
      hold,
      glossyEnabled: glossyEnabled(),
      zonesInfo,
      zonesDirty: zonesDirty(),
      busy: () => busy,
      jobStarted: onJobStarted,
      changed: (what) => afterModalChange(what),
    };
  }

  function openToolModal(kind: string): void {
    const hold = detail?.hold;
    if (!hold || activeModal) return;
    if (tool !== 'none' || zoneTool !== 'rotate') {
      tool = 'none';
      selectZoneTool('rotate');
    }
    const ctx = modalContext(hold);
    const modal = kind === 'smooth' ? openSmoothModal(ctx) : kind === 'eraser' ? openEraserModal(ctx) : openPhotoModal(ctx);
    activeModal = modal;
    modal.onDispose(() => {
      if (activeModal === modal) activeModal = null;
    });
  }

  /**
   * Dopo una modifica salvata in un modale: riepilogo aggiornato; se cambia ciò che si vede (forma levigata, zone,
   * colori dalla foto) modello del dettaglio e anteprima rifatti senza toccare le zone non salvate.
   */
  async function afterModalChange(what: ChangeKind): Promise<HoldSummary | null> {
    if (holdId == null) return null;
    try {
      list = await api.holds(sessionId);
      const summary = list.holds.find((item) => item.id === holdId) ?? null;
      if (!summary) {
        renderGrid();
        return null;
      }
      if (what === 'pending') {
        corrections = summary.settings?.corrections.map((item) => ({ ...item, center: [...item.center] })) ?? corrections;
        updateSummary(summary);
        refreshShapeFields(summary);
        renderCorrections();
        return summary;
      }
      // Zone o aspetto rifatti nel modale (es. "Riapplica"): l'esito della rigenerazione con "da rifare" non vale più.
      if (summary.zones?.state !== 'stale' && !summary.photoTransfers?.toReapply.length) rebuildOutcome = null;
      updateSummary(summary);
      corrections = summary.settings?.corrections.map((item) => ({ ...item, center: [...item.center] })) ?? corrections;
      renderCorrections();
      refreshShapeFields(summary);
      const model = viewer?.loaded;
      if (model) {
        if (what === 'zones' || what === 'shape') await loadZones(summary);
        await loadLook(summary);
        applyMode();
        if (!summary.hasPreview) {
          await uploadPreview(sessionId, summary, model, previewAppearance(), shownShape());
          applyMode();
          list = await api.holds(sessionId);
          const fresh = list.holds.find((item) => item.id === holdId);
          if (fresh) {
            updateSummary(fresh);
            return fresh;
          }
        }
      }
      return summary;
    } catch (error) {
      showMessage(message, errorText(error), 'error');
      return null;
    }
  }

  /** Forma levigata della presa e colori dalla foto della presa mostrata (calcolati nel browser come l'export). */
  async function loadLook(hold: HoldSummary): Promise<void> {
    const model = viewer?.loaded;
    if (!model) return;
    try {
      const [shape, look] = await Promise.all([
        savedHoldShape(sessionId, hold),
        needsServerAppearance(hold) ? api.appearance(sessionId, hold.id) : Promise.resolve(null),
      ]);
      holdShape = shape;
      photoLook = look;
    } catch (error) {
      holdShape = null;
      photoLook = null;
      showMessage(message, `Levigatura o colori dalla foto non calcolati: ${errorText(error)}`, 'error');
    }
    setBaseShape(model, shownShape());
  }

  /** Forma levigata della presa mostrata (metri), o null. */
  function shownShape(): Float32Array | null {
    return holdShape?.positionsM ?? null;
  }

  /** Aspetto dell'anteprima e dell'export: zone salvate (se usate) più colori dalla foto. */
  function previewAppearance(): ZoneAppearance | null {
    return mergeAppearance(glossyEnabled() ? appearanceFromInfo(zonesInfo) : null, photoLook);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Barra della forma: messe a punto da applicare, "Rigenera la presa", avanzamento ed esito

  function renderShapeBar(hold: HoldSummary): void {
    const bar = part('[data-shape-bar]');
    if (!bar) return;
    const running = busy && runningJob != null;
    const state = shapeState(hold, running || busy);
    const zonesValid = (zonesInfo?.state ?? hold.zones?.state) === 'valid';
    const showOutcome = rebuildOutcome && !running;
    bar.dataset.kind = state.kind;
    bar.innerHTML = `
      <div class="shape-bar-head">
        <strong>${escapeHtml(state.title)}</strong>
        <span class="effect-chip" data-effect="rebuild">forma</span>
      </div>
      ${state.changes.length ? `<ul class="shape-changes">${state.changes.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
      ${
        running
          ? `<div class="shape-progress"><progress max="1" value="${runningJob?.fraction ?? 0}"></progress>
              <span class="hint">${escapeHtml(runningJob?.description ?? '')} · ${escapeHtml(describeShapeProgress(runningJob))}</span></div>`
          : ''
      }
      ${
        showOutcome
          ? `<div class="shape-outcome" data-kind="${rebuildOutcome!.kind}"><p>${escapeHtml(rebuildOutcome!.text)}</p>
              ${rebuildOutcome!.todo.length ? `<p><strong>Da rifare:</strong></p><ul>${rebuildOutcome!.todo.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}</div>`
          : ''
      }
      <div class="row end">
        <button type="button" data-detail-action="revert" ${state.canRevert && !busy ? '' : 'disabled'}
          title="Rimette i parametri della forma dell'ultima ricostruzione (taglio, levigatura, triangoli, zona lucida, correzioni locali).">Annulla le modifiche</button>
        <button type="button" class="${state.emphasize ? 'primary' : ''}" data-detail-action="rebuild" ${state.canRebuild && !busy ? '' : 'disabled'}
          title="Ricostruisce la presa con i parametri della forma attuali.">Rigenera la presa</button>
      </div>
      ${
        zonesValid && state.canRebuild
          ? '<p class="hint warning">Le zone grip e lucido salvate valgono per la forma attuale: rigenerando andranno rifatte.</p>'
          : ''
      }`;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Pannello 1: Presa

  function renderHoldBody(hold: HoldSummary): void {
    const box = part('[data-hold-body]');
    if (!box) return;
    const metrics = detail?.metrics as Record<string, unknown> | null | undefined;
    const statusValue = hold.statusSetByUser ? hold.status ?? 'auto' : 'auto';
    const statusOption = (value: HoldStatus | 'auto', label: string) =>
      `<option value="${value}" ${statusValue === value ? 'selected' : ''}>${label}</option>`;
    const elapsed = hold.lastReconstruction?.durationSeconds;
    const indicators = qualityIndicators(hold);
    const fill = hold.glossyFill?.applied ? hold.glossyFill : null;
    box.innerHTML = `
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
      ${indicators.length ? `<ul class="indicators detail-indicators">${indicators.map((item) => `<li data-level="${item.level}">${escapeHtml(item.text)}</li>`).join('')}</ul>` : ''}
      ${hold.statusReasons.length ? `<ul class="notices">${hold.statusReasons.map((text) => `<li data-level="warning">${escapeHtml(text)}</li>`).join('')}</ul>` : ''}
      ${hold.statusNotes?.length ? `<ul class="notices">${hold.statusNotes.map((text) => `<li data-level="info">${escapeHtml(text)}</li>`).join('')}</ul>` : ''}
      ${
        hold.autoMerge
          ? `<p class="hint warning">Regione unita automaticamente da ${hold.autoMerge.parts} parti attraverso un buco senza dati di ${formatNumber(hold.autoMerge.holeAreaMm2, 0)} mm²:
              se in realtà sono due prese, dividila nell'<a href="${identifyHash}">identificazione</a>.</p>`
          : ''
      }
      ${hold.warnings.length ? `<ul class="notices">${hold.warnings.map((text) => `<li data-level="warning">${escapeHtml(text)}</li>`).join('')}</ul>` : ''}
      <details class="subpanel">
        <summary>Misure e metriche</summary>
        <dl class="metrics">
          <dt>Ingombro</dt><dd>${describeSize(hold.sizeMm)}</dd>
          <dt>Triangoli</dt><dd>${hold.triangles != null ? formatNumber(hold.triangles) : '—'}</dd>
          <dt>Volume</dt><dd>${hold.volumeMm3 != null ? `${formatNumber(hold.volumeMm3 / 1000, 1)} cm³` : '—'}</dd>
          <dt>Superficie ricostruita</dt><dd>${hold.reconstructedAreaRatio != null ? `${formatNumber(hold.reconstructedAreaRatio * 100, 1)}%` : '—'}${
            fill ? ` (fuori dalla zona lucida ${formatNumber((fill.reconstructedAreaRatioOutsideFill ?? 0) * 100, 1)}%)` : ''
          }</dd>
          ${fill ? `<dt>Zona lucida tesa</dt><dd>${formatNumber((fill.filledSurfaceAreaRatio ?? 0) * 100, 1)}% della superficie, ${formatNumber(fill.areaMm2 ?? 0, 0)} mm² in pianta</dd>` : ''}
          <dt>Controlli</dt><dd>${hold.hasReconstruction ? (hold.failedChecks.length ? `non superati: ${escapeHtml(hold.failedChecks.join(', '))}` : 'superati') : '—'}</dd>
          <dt>Celle senza dati</dt><dd>${formatNumber(hold.noDataFraction * 100, 1)}%</dd>
          <dt>Bordo del pannello</dt><dd>${hold.touchesBorder ? 'la tocca' : 'non la tocca'}</dd>
          <dt>Bordi aperti della scansione</dt><dd>${hold.openBoundaries ? `${hold.openBoundaries.count} (perimetro max ${formatNumber(hold.openBoundaries.maxPerimeterMm, 1)} mm)` : '—'}</dd>
          <dt>Colore</dt><dd><span class="swatch" style="background:${cssColor(hold.scanColorSrgb)}"></span> scansione
            <span class="swatch" style="background:${cssColor(hold.finalColorSrgb)}"></span> finale</dd>
          <dt>Mesh grezza</dt><dd>${formatNumber(detail?.rawVertices ?? 0)} vertici, ${formatNumber(detail?.rawTriangles ?? 0)} triangoli</dd>
          <dt>Ultima ricostruzione</dt><dd>${elapsed != null ? `${formatNumber(elapsed, 1)} s` : '—'}${hold.lastReconstruction?.peakMemoryMb != null ? `, picco ${formatNumber(hold.lastReconstruction.peakMemoryMb, 0)} MB` : metrics?.peakMemoryMb != null ? `, picco ${formatNumber(Number(metrics.peakMemoryMb), 0)} MB` : ''}</dd>
        </dl>
      </details>`;
    updateBusy();
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Pannello 2: Forma (ricostruzione)

  function shapeBodyHtml(hold: HoldSummary): string {
    const settings = hold.settings;
    const glossy = glossyFillValues(settings);
    const { minThreshold, maxThreshold, minWindowMm, maxWindowMm } = GLOSSY_FILL_LIMITS;
    return `
      <h4>Parametri</h4>
      <div class="row">
        <label title="Quota sotto la quale la scansione è scartata e la base ricostruita.">Altezza del taglio (mm) <input data-setting="cutHeightMm" inputmode="decimal" size="5" value="${settings ? formatNumber(settings.cutHeightMm, 1) : ''}" /></label>
        <label>Triangoli <input data-setting="targetTriangles" inputmode="numeric" size="7" value="${settings?.targetTriangles ?? ''}" /></label>
      </div>
      <p class="hint">Levigatura della ricostruzione: ${settings?.smoothingIterations ?? '—'} iterazioni — si regola in <button type="button" class="link" data-open-modal="smooth">«Leviga…»</button>.</p>
      <h4>Zona lucida come superficie tesa</h4>
      <p class="hint">Dove la scansione della parte lucida è scarsa o incoerente, la ricostruzione la sostituisce con una superficie tesa tra i bordi ben scansionati.</p>
      <div class="row">
        <label>Passo
          <select data-glossy-field="mode">
            ${glossyFillModeOptions(glossyEnabled()).map((option) => `<option value="${option.value}" ${glossy.mode === option.value ? 'selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}
          </select></label>
        <label>Isole di dati nella zona
          <select data-glossy-field="islands">
            ${GLOSSY_FILL_ISLANDS.map((option) => `<option value="${option.value}" title="${escapeHtml(option.help)}" ${glossy.islands === option.value ? 'selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}
          </select></label>
        <label>Forma della zona
          <select data-glossy-field="surface">
            ${GLOSSY_FILL_SURFACES.map((option) => `<option value="${option.value}" title="${escapeHtml(option.help)}" ${glossy.surface === option.value ? 'selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}
          </select></label>
      </div>
      <p class="hint">Forma: "piana o tesa" per fasce piane o rigate (predefinita); "curva o bombata" per zone tonde o a calotta, perché prosegue la pendenza dei bordi.</p>
      <p class="hint" data-glossy-status>${escapeHtml(describeGlossyFill(hold))}</p>
      <details class="subpanel">
        <summary>Avanzate</summary>
        <div class="row">
          <label title="Una cella è poco coperta se la quota di dati buoni nella finestra è sotto la soglia: più alta = zona più ampia.">Soglia di copertura (${formatNumber(minThreshold, 1)}–${formatNumber(maxThreshold, 1)})
            <input data-glossy-field="coverageThreshold" inputmode="decimal" size="5" value="${formatNumber(glossy.coverageThreshold, 2)}" /></label>
          <label title="Lato della finestra in cui si misura la copertura.">Finestra (mm, ${minWindowMm}–${maxWindowMm})
            <input data-glossy-field="coverageWindowMm" inputmode="decimal" size="5" value="${formatNumber(glossy.coverageWindowMm, 1)}" /></label>
        </div>
      </details>
      <h4>Correzioni locali</h4>
      <div class="row" role="group" aria-label="Correzione con un clic sul modello">
        <button type="button" data-tool="none" aria-pressed="${tool === 'none'}">Ruota la vista</button>
        <button type="button" data-tool="fill" aria-pressed="${tool === 'fill'}">Riempi qui</button>
        <label>Raggio (mm) <input data-field="radius" inputmode="decimal" value="5" size="5" /></label>
      </div>
      <ol class="corrections" data-corrections></ol>
      <p class="hint" data-smooth-corrections></p>
      <p class="hint">Per correggere il contorno della presa torna all'<a href="${identifyHash}">identificazione</a>: alla nuova
        "conferma e dividi" verranno estratte di nuovo solo le regioni cambiate.</p>`;
  }

  /** Aggiorna i campi del pannello "Forma" dai parametri attuali (dopo "Annulla le modifiche"). */
  function refreshShapeFields(hold: HoldSummary): void {
    const settings = hold.settings;
    const set = (selector: string, value: string) => {
      const field = detailBox.querySelector<HTMLInputElement | HTMLSelectElement>(selector);
      if (field) field.value = value;
    };
    if (settings) {
      set('[data-setting="cutHeightMm"]', formatNumber(settings.cutHeightMm, 1));
      set('[data-setting="targetTriangles"]', String(settings.targetTriangles));
    }
    const glossy = glossyFillValues(settings);
    set('[data-glossy-field="mode"]', glossy.mode);
    set('[data-glossy-field="islands"]', glossy.islands);
    set('[data-glossy-field="surface"]', glossy.surface);
    set('[data-glossy-field="coverageThreshold"]', formatNumber(glossy.coverageThreshold, 2));
    set('[data-glossy-field="coverageWindowMm"]', formatNumber(glossy.coverageWindowMm, 1));
    const status = part('[data-glossy-status]');
    if (status) status.textContent = describeGlossyFill(hold);
  }

  function renderCorrections(): void {
    const box = part('[data-corrections]');
    if (box) {
      box.innerHTML =
        corrections
          .map((item, index) =>
            item.mode === 'fill' ? `<li>${escapeHtml(describeCorrection(item))} <button type="button" class="icon-button" data-remove="${index}" aria-label="Togli">×</button></li>` : '',
          )
          .join('') || '<li class="hint">Nessuna correzione "riempi qui".</li>';
    }
    const smoothCount = corrections.filter((item) => item.mode !== 'fill').length;
    const smoothNote = part('[data-smooth-corrections]');
    if (smoothNote) {
      smoothNote.innerHTML = `Correzioni "liscia qui": ${smoothCount} — si gestiscono in <button type="button" class="link" data-open-modal="smooth">«Leviga…»</button>.`;
    }
    viewer?.setCorrections(corrections);
    const hint = part('[data-pick-hint]');
    if (hint) {
      const zoneName = paintValue === GLOSSY ? 'lucido' : 'grip';
      hint.textContent =
        glossyEnabled() && zoneTool === 'fill'
          ? `Finitura: clic sul modello per riempire di ${zoneName} l'area fino agli spigoli vivi o ai salti di colore. Ctrl+Z annulla.`
          : glossyEnabled() && zoneTool === 'brush'
            ? `Finitura: trascina con il tasto sinistro per dipingere di ${zoneName}; tasto destro per ruotare. Ctrl+Z annulla.`
            : tool === 'none'
              ? 'Trascina per ruotare, rotella per lo zoom, tasto destro per spostare.'
              : 'Forma: clic sul modello per riempire in quel punto (raggio nel pannello "Forma"); vale dopo "Rigenera la presa".';
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Pannello 3: Finitura (zone grip e lucido, §6.9)

  function finishBodyHtml(hold: HoldSummary): string {
    if (!glossyEnabled()) {
      return '<p class="hint">Le zone grip e lucido si usano con "Prese lucide" attivo (casella in alto): senza, la presa si esporta con una sola finitura.</p>';
    }
    if (!hold.hasReconstruction || !hold.upToDate) {
      return '<p class="hint">Le zone si disegnano sulla forma ricostruita: rigenera prima la presa.</p>';
    }
    return zonesCardHtml(hold);
  }

  function zonesCardHtml(hold: HoldSummary): string {
    const tolerance = formatNumber(fillTolerance, 1);
    return `
      <div data-zones-card>
        ${hold.pendingChanges ? '<p class="hint warning">Ci sono messe a punto della forma non applicate: le zone si disegnano sulla forma attuale e andranno rifatte dopo "Rigenera la presa". Conviene rigenerare prima.</p>' : ''}
        <p class="hint" data-zones-status>Caricamento delle zone…</p>
        <h4>Proposte (modifiche non salvate)</h4>
        <div class="row" data-zone-proposals></div>
        <p class="hint" data-zones-proposal></p>
        <h4>Ritocco</h4>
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
        <p class="hint" data-glossy-smoothing-note></p>
        <div class="row end">
          <button type="button" data-zone-action="delete">Rimuovi le zone</button>
          <button type="button" data-zone-action="discard">Scarta le modifiche</button>
          <button type="button" class="primary" data-zone-action="save">Salva le zone</button>
        </div>
        <details class="subpanel">
          <summary>Aiuto</summary>
          <p class="hint">Il riempimento si ferma agli spigoli vivi (oltre 25° tra le facce) e ai salti di colore oltre la tolleranza.
            Con il pennello il tasto sinistro dipinge, il destro ruota la vista. Le zone usano la ricostruzione attuale:
            una nuova ricostruzione le rende non più valide. La levigatura della zona lucida si regola in «Leviga…»: muove
            solo i vertici interni alla zona lucida e si vede in "Colore finale" e "Zone".</p>
        </details>
      </div>`;
  }

  /** Pulsanti delle proposte: "Lucido dalla zona riempita" primaria se il modello ha la zona riempita. */
  function renderProposals(): void {
    const box = part('[data-zone-proposals]');
    if (!box) return;
    const state = viewer?.loaded ? zoneData(viewer.loaded) : null;
    const hasFilled = hasFlaggedVertex(state?.filled);
    box.innerHTML = zoneProposals(hasFilled)
      .map((item) => `<button type="button" class="${item.primary ? 'primary' : ''}" data-zone-action="${item.action}" title="${escapeHtml(item.title)}">${escapeHtml(item.label)}</button>`)
      .join('');
    for (const button of box.querySelectorAll<HTMLButtonElement>('button')) button.disabled = busy || !editor;
  }

  /** Zone da mostrare nel colore finale e nella modalità "zone": modifiche non salvate comprese. */
  function currentAppearance(): ZoneAppearance | null {
    // Senza zone in modifica: aspetto salvato (zone in uso e colori dalla foto), come l'export.
    if (!glossyEnabled() || !editor) return mergeAppearance(null, photoLook);
    if (!editor.dirty && photoLook) {
      const saved = appearanceFromInfo(zonesInfo);
      return mergeAppearance(saved ? { ...saved, smoothing, strength } : null, photoLook);
    }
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
    if (detail?.hold) renderTools(detail.hold);
  }

  function setMode(next: ColorMode): void {
    mode = next;
    for (const radio of detailBox.querySelectorAll<HTMLInputElement>('input[name="color-mode"]')) radio.checked = radio.value === mode;
    applyMode();
  }

  async function loadZones(hold: HoldSummary): Promise<void> {
    const model = viewer?.loaded;
    if (!glossyEnabled() || !model || !part('[data-zones-card]')) return;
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
    renderProposals();
    renderZonesStatus();
    if (detail?.hold) renderShapeBar(detail.hold);
    applyMode();
  }

  function renderZonesStatus(): void {
    const box = part('[data-zones-status]');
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
      if (zonesDirty()) lines.push('<strong>Modifiche non salvate.</strong>');
    }
    if (zoneNote) lines.push(escapeHtml(zoneNote));
    box.innerHTML = lines.join(' ');
    const smoothingNote = part('[data-glossy-smoothing-note]');
    if (smoothingNote) {
      smoothingNote.innerHTML = `Levigatura della zona lucida: ${savedSmoothing > 0 ? `${savedSmoothing} passate, ${savedStrength}` : 'nessuna'} — si regola in <button type="button" class="link" data-open-modal="smooth">«Leviga…»</button> (con le zone salvate).`;
    }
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

  /** Applica etichette calcolate nel browser da una proprietà per vertice (proposta non salvata). */
  function applyFlagProposal(labels: Uint8Array, label: string): void {
    const state = viewer?.loaded ? zoneData(viewer.loaded) : null;
    if (!editor || !state) return;
    editor.replaceAll(labels);
    proposalApplied = false;
    setMode('zones');
    renderZonesStatus();
    showMessage(
      message,
      `${label} (${describeFractions(zoneFractions(labels, state.data.areas))}), non ancora salvato: rifinisci con pennello e riempimento, poi "Salva le zone".`,
    );
  }

  async function zoneAction(action: string): Promise<void> {
    const hold = detail?.hold;
    if (!hold || holdId == null || busy) return;
    const model = viewer?.loaded;
    try {
      switch (action) {
        case 'propose': {
          const response = await api.proposeZones(sessionId, holdId);
          const note = part('[data-zones-proposal]');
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
        case 'from-filled': {
          const state = model ? zoneData(model) : null;
          if (!editor || !state) return;
          if (!hasFlaggedVertex(state.filled)) {
            showMessage(message, 'La ricostruzione non ha una zona lucida resa superficie tesa: accendi il passo nel pannello "Forma" e rigenera la presa.', 'error');
            return;
          }
          const labels = labelsFromFilled(state.positions, state.index, state.filled!, state.data.adjacency, BASE_EPSILON_M);
          if (!labels.includes(GLOSSY)) {
            showMessage(message, 'La zona riempita non copre nessun triangolo fuori dalla base.');
            return;
          }
          applyFlagProposal(labels, 'Lucido dalla zona riempita');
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
          applyFlagProposal(labels, 'Lucido dove manca la scansione');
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
          rebuildOutcome = null;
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
          rebuildOutcome = null;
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
      await uploadPreview(sessionId, hold, model, previewAppearance(), shownShape());
      applyMode();
    }
    list = await api.holds(sessionId);
    const summary = list.holds.find((item) => item.id === hold.id);
    if (summary) updateSummary(summary);
    else renderGrid();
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
      list = await api.holds(sessionId);
      const toRebuild = list.holds.filter((hold) => hold.hasReconstruction && hold.pendingChanges).length;
      showMessage(
        message,
        (enabled
          ? 'Prese lucide attive: le zone salvate tornano in uso. Le anteprime delle prese con zone vanno rigenerate.'
          : 'Prese lucide disattivate: le zone restano su disco ma anteprime ed export usano una sola finitura.') +
          (toRebuild > 0 ? ` Prese con messe a punto da applicare (filtro "Da estrarre o ricostruire"): ${toRebuild}; nessuna è stata ricostruita.` : ''),
      );
      if (!enabled && mode === 'zones') mode = 'scan';
      if (!enabled) selectZoneTool('rotate');
      renderGrid();
      if (holdId != null) await loadDetail();
    } catch (error) {
      glossyToggle.checked = !enabled;
      showMessage(message, errorText(error), 'error');
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Pannello 4: Anteprima ed export

  function renderOutputBody(hold: HoldSummary): void {
    const box = part('[data-output-body]');
    if (!box) return;
    const status = exportStatus(hold, glossyEnabled());
    box.innerHTML = `
      <div class="output-preview checker">
        ${hold.hasPreview ? `<img alt="Anteprima di ${escapeHtml(hold.name)}" src="${api.holdPreviewUrl(sessionId, hold.id, previewKey(hold))}" />` : '<p class="hint">Nessuna anteprima della forma attuale.</p>'}
      </div>
      <p class="${status.included ? 'hint' : 'hint warning'}">${escapeHtml(status.text)}</p>
      <div class="row end">
        <button type="button" data-detail-action="preview" ${hold.hasReconstruction && hold.upToDate ? '' : 'disabled'}>Rigenera l'anteprima</button>
        <a class="button" href="${routeHash({ screen: 'export', sessionId })}">Vai all'export…</a>
      </div>`;
    updateBusy();
  }

  async function regeneratePreview(): Promise<void> {
    const hold = detail?.hold;
    const model = viewer?.loaded;
    if (!hold || !model) return;
    try {
      await uploadPreview(sessionId, hold, model, previewAppearance(), shownShape());
      applyMode();
      list = await api.holds(sessionId);
      const summary = list.holds.find((item) => item.id === hold.id);
      if (summary) updateSummary(summary);
      showMessage(message, 'Anteprima rigenerata.');
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  async function showModel(hold: HoldSummary): Promise<void> {
    const container = part('[data-viewer]');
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
      holdShape = null;
      photoLook = null;
      await loadLook(hold);
      if (disposed || viewer?.loaded !== model) return;
      applyMode();
      viewer.setCorrections(corrections);
      loadedVersion = hold.version;
      await loadZones(hold);
      if (!hold.hasPreview && !busy) {
        // Anteprima della ricostruzione attuale (levigatura della presa, zone salvate e colori dalla foto): serve alla
        // miniatura e all'export.
        await uploadPreview(sessionId, hold, model, previewAppearance(), shownShape());
        applyMode();
        list = await api.holds(sessionId);
        const summary = list.holds.find((item) => item.id === hold.id);
        if (summary) updateSummary(summary);
        else renderGrid();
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
      showMessage(message, 'Correzione salvata: si applica con "Rigenera la presa".');
      if (summary) updateSummary(summary);
      renderCorrections();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  /** Aggiorna elenco, griglia e le parti del dettaglio che dipendono dal riepilogo (senza ricaricare il modello). */
  function updateSummary(summary: HoldSummary): void {
    if (list) list = { ...list, holds: list.holds.map((item) => (item.id === summary.id ? summary : item)) };
    if (detail && summary.id === holdId) {
      detail = { ...detail, hold: summary };
      renderShapeBar(summary);
      renderHoldBody(summary);
      renderOutputBody(summary);
      const status = part('[data-glossy-status]');
      if (status) status.textContent = describeGlossyFill(summary);
      const name = part('[data-hold-name]');
      if (name) name.textContent = summary.name;
    }
    renderGrid();
  }

  async function saveField(patch: Parameters<typeof api.patchHold>[2], done = 'Salvato.'): Promise<boolean> {
    if (holdId == null) return false;
    try {
      const summary = await api.patchHold(sessionId, holdId, patch);
      if (summary) updateSummary(summary);
      showMessage(message, done);
      return true;
    } catch (error) {
      showMessage(message, errorText(error), 'error');
      return false;
    }
  }

  /** PATCH dei parametri della forma cambiati nei campi (taglio, levigatura, triangoli, zona lucida); false se un valore non è valido. */
  async function flushShapeFields(): Promise<boolean> {
    const hold = detail?.hold;
    if (holdId == null || !hold?.settings) return false;
    const read = (selector: string) => detailBox.querySelector<HTMLInputElement | HTMLSelectElement>(selector)?.value ?? '';
    const settings = settingsPatch(
      { cutHeightMm: read('[data-setting="cutHeightMm"]'), smoothingIterations: String(hold.settings.smoothingIterations), targetTriangles: read('[data-setting="targetTriangles"]') },
      hold.settings,
    );
    if (!settings.ok) {
      showMessage(message, settings.error, 'error');
      return false;
    }
    const glossy = glossyFillPatch(
      {
        mode: read('[data-glossy-field="mode"]'),
        islands: read('[data-glossy-field="islands"]'),
        surface: read('[data-glossy-field="surface"]'),
        coverageThreshold: read('[data-glossy-field="coverageThreshold"]'),
        coverageWindowMm: read('[data-glossy-field="coverageWindowMm"]'),
      },
      hold.settings,
    );
    if (!glossy.ok) {
      showMessage(message, glossy.error, 'error');
      return false;
    }
    const body = { ...settings.body, ...glossy.body };
    if (Object.keys(body).length === 0) return true;
    return saveField(body, 'Messa a punto salvata: si applica con "Rigenera la presa".');
  }

  async function rebuild(): Promise<void> {
    const hold = detail?.hold;
    if (holdId == null || !hold?.settings) return;
    if (!(await flushShapeFields())) return;
    const current = detail?.hold ?? hold;
    const confirmation = rebuildConfirmation(current, zonesInfo?.state, glossyEnabled());
    if (confirmation && !window.confirm(confirmation)) return;
    if (zonesDirty() && !window.confirm('Ci sono zone non salvate: rigenerando andranno perse. Continuare?')) return;
    try {
      await api.rebuild(sessionId, holdId);
      rebuildRequest = { holdId, zonesWereValid: (zonesInfo?.state ?? current.zones?.state) === 'valid' };
      rebuildOutcome = null;
      busy = true;
      updateBusy();
      showMessage(message, `Rigenerazione di «${current.name}» avviata.`);
      onJobStarted();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  async function revert(): Promise<void> {
    const hold = detail?.hold;
    if (holdId == null || !hold) return;
    try {
      const summary = await api.patchHold(sessionId, holdId, { revertToLastReconstruction: true });
      if (summary) {
        corrections = summary.settings?.corrections.map((item) => ({ ...item, center: [...item.center] })) ?? [];
        updateSummary(summary);
        refreshShapeFields(summary);
        renderCorrections();
      }
      showMessage(message, 'Parametri della forma riportati a quelli dell\'ultima ricostruzione.');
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
      'input:not([name="color-mode"]), select, button[data-remove], button[data-zone-action], button[data-detail-action="preview"]',
    )) {
      element.disabled = busy;
    }
    const preview = detailBox.querySelector<HTMLButtonElement>('button[data-detail-action="preview"]');
    if (preview && detail?.hold && !(detail.hold.hasReconstruction && detail.hold.upToDate)) preview.disabled = true;
    renderZonesStatus();
    const proposals = part('[data-zone-proposals]');
    if (proposals) for (const button of proposals.querySelectorAll<HTMLButtonElement>('button')) button.disabled = busy || !editor;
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
    const modalButton = target.closest<HTMLButtonElement>('[data-open-modal]');
    if (modalButton) {
      openToolModal(modalButton.dataset.openModal ?? '');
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
      case 'revert':
        void revert();
        break;
      case 'preview':
        void regeneratePreview();
        break;
    }
  });

  // Apertura e chiusura dei pannelli: l'evento "toggle" non risale, si ascolta in cattura.
  root.addEventListener(
    'toggle',
    (event) => {
      const panel = event.target as HTMLElement;
      if (panel instanceof HTMLDetailsElement && panel.dataset.panel) rememberedPanels.set(panel.dataset.panel as PanelId, panel.open);
    },
    true,
  );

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
    if (target.dataset.setting || target.dataset.glossyField) {
      // Parametri della forma: salvati subito, applicati con "Rigenera la presa".
      void flushShapeFields();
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
    runningJob = null;
    const request = rebuildRequest;
    rebuildRequest = null;
    if (job.state === 'failed') showMessage(message, `Lavoro non riuscito: ${job.error ?? ''}`, 'error');
    else if (job.state === 'completed') showMessage(message, `${job.description}: completato.`);
    void (async () => {
      await load();
      // Esito della rigenerazione avviata da qui: stato, cosa rifare (zone non più valide), pannello "Finitura" aperto.
      const hold = detail?.hold;
      if (!request || !hold || hold.id !== request.holdId || disposed) return;
      if (job.state === 'completed' && hold.hasReconstruction) {
        const todo = afterRebuildTodo(hold, request.zonesWereValid, glossyEnabled());
        rebuildOutcome = { kind: 'info', text: `Presa rigenerata: ${describeStatus(hold)}.`, todo };
        if (todo.some((item) => item.includes('Finitura'))) rememberedPanels.set('finish', true);
      } else {
        rebuildOutcome = {
          kind: 'error',
          text: job.state === 'canceled' ? 'Rigenerazione annullata: resta la forma precedente.' : `Rigenerazione non riuscita: ${job.error ?? hold.lastReconstruction?.message ?? ''}`,
          todo: [],
        };
      }
      renderShapeBar(hold);
      const finish = detailBox.querySelector<HTMLDetailsElement>('details[data-panel="finish"]');
      if (finish && rememberedPanels.get('finish')) finish.open = true;
    })();
  };
  const onJobUpdated = (event: Event) => {
    const job = (event as CustomEvent<JobInfo | null>).detail;
    const running = Boolean(job && job.state === 'running' && job.sessionId === sessionId);
    runningJob = running ? job : null;
    if (running !== busy) {
      busy = running;
      renderGrid();
      updateBusy();
    }
    if (detail?.hold) renderShapeBar(detail.hold);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z' || !editor || !glossyEnabled() || modalOpen()) return;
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
    activeModal?.close(true);
    window.removeEventListener(JOB_FINISHED_EVENT, onJobFinished);
    window.removeEventListener(JOB_UPDATED_EVENT, onJobUpdated);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('beforeunload', onBeforeUnload);
    viewer?.dispose();
    void loadedVersion;
    void session;
  };
}
