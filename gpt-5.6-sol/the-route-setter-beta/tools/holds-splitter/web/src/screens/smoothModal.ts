/**
 * Modale "Leviga": tutte le levigature della presa in un posto, nell'ordine in cui si applicano.
 * 1. Levigatura della presa (potenziometro 0–100, si applica subito dopo "Salva"): anteprima dal vivo calcolata nel
 *    browser con la stessa funzione del server (Web Worker), protezione degli spigoli sempre attiva (visibile e con la
 *    sensibilità regolabile), area facoltativa "leviga solo qui" / "proteggi qui", misure e avvertenza.
 * 2. Levigatura della ricostruzione (Taubin nel worker) e 3. "liscia qui": messe a punto, valgono con "Rigenera".
 * 4. Levigatura della zona lucida (con le zone salvate): si applica subito.
 * Tutto si salva insieme con un solo PATCH del quadro unico; chiudere con modifiche non salvate chiede conferma.
 */
import { api } from '../api/client';
import type { HoldSummary, SmoothingOverview, ZonesInfo } from '../api/types';
import { errorText, escapeHtml } from '../dom';
import { formatNumber } from '../format';
import { DEFAULT_EDGE_SENSITIVITY, HOLD_SMOOTHING_MAX_LEVEL, type HoldSmoothingMetrics } from '../holds/holdSmoothing';
import { finalAppearance, mergeAppearance } from '../holds/previews';
import {
  describeSensitivity,
  draftChanges,
  draftFrom,
  draftPatch,
  smoothMarkers,
  smoothingKnobText,
  SMOOTHING_KNOB_TICKS,
  type SmoothingDraft,
} from '../holds/smoothingDraft';
import { HoldSmoothingService, mmToMeters, reconMeshFrom, type SmoothingOutcome } from '../holds/smoothingService';
import { SMOOTHING_MASK_LIMITS } from '../holds/strokes';
import { viewToHoldMm } from '../holds/viewFrame';
import { applyColorMode, setBaseShape, showVertexTints, type HoldViewer, type LoadedHold, type TriangleHit, type ZoneAppearance } from '../holds/viewer';
import { MAX_GLOSSY_SMOOTHING } from '../holds/zones';
import { parseDecimal } from '../holds/review';
import { Knob } from '../ui/knob';
import { Modal } from '../ui/modal';
import { openModalViewer, renderPendingStatus, sectionHead, type HoldModalContext } from './holdModals';

type Tool = 'rotate' | 'leviga' | 'proteggi' | 'liscia';
type View = 'smoothed' | 'original';
type Colors = 'scan' | 'final' | 'displacement';

/** Tinte: spigoli protetti (magenta), area "leviga solo qui" (verde), area "proteggi qui" (azzurro). */
const EDGE_TINT = [0.95, 0.05, 0.75];
const AREA_SMOOTH_TINT = [0.15, 0.75, 0.2];
const AREA_PROTECT_TINT = [0.1, 0.45, 0.95];
/** Soglie (mm) e tinte della vista "Spostamento": giallo, arancio, rosso, viola. */
const DISPLACEMENT_STEPS_MM = [0.05, 0.2, 0.5, 1.5];
const DISPLACEMENT_TINTS = [
  [1.0, 0.9, 0.2],
  [1.0, 0.55, 0.05],
  [0.9, 0.1, 0.1],
  [0.55, 0.0, 0.6],
];

/** Apre il modale "Leviga". */
export function openSmoothModal(ctx: HoldModalContext): Modal {
  let hold: HoldSummary = ctx.hold;
  let overview: SmoothingOverview | null = null;
  let draft: SmoothingDraft | null = null;
  let viewer: HoldViewer | null = null;
  let model: LoadedHold | null = null;
  let service: HoldSmoothingService | null = null;
  let outcome: SmoothingOutcome | null = null;
  let computing = false;
  let tool: Tool = 'rotate';
  let view: View = 'smoothed';
  let colors: Colors = 'scan';
  let showEdges = true;
  let brushRadius = 5;
  let smoothRadius = 5;
  let stroke: { kind: 'leviga' | 'proteggi'; radiusMm: number; points: number[][] } | null = null;
  let appearance: ZoneAppearance | null = null;
  let zonesInfo: ZonesInfo | null = ctx.zonesInfo;
  let saving = false;
  let reconPositions: Float32Array | null = null;

  const unsaved = () => {
    if (!overview || !draft) return null;
    const changes = draftChanges(overview, draft);
    return changes.length > 0 ? `Levigature non salvate: ${changes.map((item) => item.text).join('; ')}.` : null;
  };
  const modal = new Modal({ title: `Leviga — ${hold.name}`, className: 'modal-smooth', unsaved });
  renderPendingStatus(modal, hold);

  modal.stage.innerHTML = `
    <div class="modal-toolbar">
      <div class="group" role="radiogroup" aria-label="Forma mostrata">
        <label class="inline"><input type="radio" name="smooth-view" value="smoothed" checked /> Forma levigata</label>
        <label class="inline"><input type="radio" name="smooth-view" value="original" /> Forma della ricostruzione</label>
      </div>
      <div class="group" role="radiogroup" aria-label="Colori">
        <label class="inline"><input type="radio" name="smooth-colors" value="scan" checked /> Colori di scansione</label>
        <label class="inline"><input type="radio" name="smooth-colors" value="final" /> Colore finale</label>
        <label class="inline" title="Quanto si sposta ogni punto rispetto alla ricostruzione"><input type="radio" name="smooth-colors" value="displacement" /> Spostamento</label>
      </div>
      <span class="displacement-legend" data-legend hidden></span>
      <button type="button" data-act="fit">Adatta</button>
    </div>
    <div class="modal-viewer hold-viewer" data-viewer></div>
    <p class="hint" data-hint></p>`;
  const viewerBox = modal.stage.querySelector<HTMLElement>('[data-viewer]')!;
  const hint = modal.stage.querySelector<HTMLElement>('[data-hint]')!;

  modal.side.innerHTML = `<p class="hint">Caricamento delle levigature…</p>`;
  modal.setLoading('Caricamento del modello e delle levigature…');

  let knob: Knob | null = null;

  function renderSide(): void {
    if (!overview || !draft) return;
    const o = overview;
    const glossy = o.glossy;
    const glossyReason = !ctx.glossyEnabled
      ? 'Serve "Prese lucide" attivo (intestazione della schermata Prese).'
      : ctx.zonesDirty
        ? 'Nel pannello "Finitura" ci sono zone non salvate: salvale o scartale prima.'
        : !glossy.available
          ? glossy.reason ?? 'Servono zone grip e lucido salvate per la forma attuale.'
          : null;
    modal.side.innerHTML = `
      <section class="modal-section" data-section="hold">
        ${sectionHead('1. Levigatura della presa', 'immediate', 'si applica subito, dopo «Salva»')}
        <p class="hint">Toglie le irregolarità della superficie fino alla scala indicata. Non cambia materiale, zone né colori.</p>
        <div class="knob-row"><div data-knob></div>
          <dl class="metrics smooth-metrics" data-metrics></dl>
        </div>
        <p class="hint warning" data-notice></p>
        <h4>Spigoli protetti <span class="effect-chip" data-effect="info">sempre attivi</span></h4>
        <p class="hint">Spigoli, tacche e fori restano fermi al bit: la levigatura lavora solo sulle superfici lisce tra loro. Spigoli netti e fori oltre circa 60° sono protetti a qualsiasi sensibilità.</p>
        <label class="inline"><input type="checkbox" data-field="show-edges" ${showEdges ? 'checked' : ''} /> Mostra gli spigoli protetti <span class="swatch" style="background:rgb(242,13,191)"></span></label>
        <label>Sensibilità: <span data-sensitivity-text>${escapeHtml(describeSensitivity(draft.edgeSensitivity))}</span>
          <input type="range" min="0" max="100" step="1" value="${draft.edgeSensitivity}" data-field="sensitivity" aria-label="Sensibilità degli spigoli" /></label>
        <p class="hint">Più alta = protegge anche pieghe meno nette (predefinita ${DEFAULT_EDGE_SENSITIVITY}).</p>
        <h4>Area (facoltativa)</h4>
        <p class="hint">Dipingi sul modello: con almeno un tratto "leviga solo qui" si leviga solo dentro i tratti; "proteggi qui" tiene ferma la parte dipinta. Tasto sinistro dipinge, destro ruota.</p>
        <div class="row" role="group" aria-label="Strumento">
          <button type="button" data-tool="rotate" aria-pressed="${tool === 'rotate'}">Ruota la vista</button>
          <button type="button" data-tool="leviga" aria-pressed="${tool === 'leviga'}">Leviga solo qui <span class="swatch" style="background:rgb(38,191,51)"></span></button>
          <button type="button" data-tool="proteggi" aria-pressed="${tool === 'proteggi'}">Proteggi qui <span class="swatch" style="background:rgb(26,115,242)"></span></button>
        </div>
        <label>Raggio del pennello (mm, ${formatNumber(SMOOTHING_MASK_LIMITS.minRadiusMm, 1)}–${SMOOTHING_MASK_LIMITS.maxRadiusMm})
          <input data-field="brush-radius" inputmode="decimal" size="5" value="${formatNumber(brushRadius, 1)}" /></label>
        <ol class="stroke-list" data-strokes></ol>
        <div class="row"><button type="button" data-act="undo-stroke">Annulla l'ultimo tratto</button><button type="button" data-act="clear-strokes">Togli tutti i tratti</button></div>
      </section>
      <section class="modal-section" data-section="recon">
        ${sectionHead('2. Levigatura della ricostruzione', 'rebuild', 'richiede «Rigenera la presa»')}
        <p class="hint">Passate di Taubin su tutta la presa durante la ricostruzione (era "Levigatura (iterazioni)" del pannello Forma). Nessuna anteprima qui: si vede dopo la rigenerazione.</p>
        <label>Iterazioni (0–${o.reconstruction.maxIterations})
          <input data-field="recon" inputmode="numeric" size="4" value="${draft.reconIterations}" /></label>
        <p class="hint">Ultima ricostruzione: ${o.reconstruction.appliedIterations ?? '—'} iterazioni.</p>
      </section>
      <section class="modal-section" data-section="local">
        ${sectionHead('3. "Liscia qui"', 'rebuild', 'richiede «Rigenera la presa»')}
        <p class="hint">Correzione locale indicata con un clic sulla forma della ricostruzione (mentre lo strumento è attivo il modello mostra la forma non levigata). "Riempi qui" resta nel pannello Forma.</p>
        <div class="row">
          <button type="button" data-tool="liscia" aria-pressed="${tool === 'liscia'}">Liscia qui (clic sul modello)</button>
          <label>Raggio (mm) <input data-field="smooth-radius" inputmode="decimal" size="5" value="${formatNumber(smoothRadius, 1)}" /></label>
        </div>
        <ol class="corrections" data-local></ol>
      </section>
      <section class="modal-section" data-section="glossy">
        ${sectionHead('4. Levigatura della zona lucida', 'immediate', 'si applica subito, dopo «Salva»')}
        ${
          glossyReason
            ? `<p class="hint warning">${escapeHtml(glossyReason)}</p>`
            : `<p class="hint">Muove solo i vertici interni alla zona lucida; grip, confine e base restano fermi. Si vede in "Colore finale".</p>
               <div class="row">
                 <label>Passate (0–${MAX_GLOSSY_SMOOTHING}) <input data-field="glossy" inputmode="numeric" size="4" value="${draft.glossyIterations}" /></label>
                 <label>Intensità <select data-field="glossy-strength">
                   <option value="normale" ${draft.glossyStrength === 'normale' ? 'selected' : ''}>normale (conserva il volume)</option>
                   <option value="forte" ${draft.glossyStrength === 'forte' ? 'selected' : ''}>forte (appiattisce, arrotonda)</option>
                 </select></label>
               </div>`
        }
      </section>
      <footer class="modal-foot">
        <div data-changes class="hint"></div>
        <div class="row end">
          <button type="button" data-act="discard">Scarta le modifiche</button>
          <button type="button" class="primary" data-act="save">Salva</button>
        </div>
      </footer>`;
    knob = new Knob(modal.side.querySelector<HTMLElement>('[data-knob]')!, {
      min: 0,
      max: HOLD_SMOOTHING_MAX_LEVEL,
      value: draft.level,
      label: 'Livello della levigatura della presa',
      ticks: SMOOTHING_KNOB_TICKS,
      format: smoothingKnobText,
    });
    knob.onInput = (value) => {
      if (!draft) return;
      draft.level = value;
      if (tool === 'liscia') selectTool('rotate');
      if (view !== 'smoothed') setView('smoothed');
      requestSmoothing();
      renderChanges();
    };
    renderStrokes();
    renderLocal();
    renderMetrics();
    renderChanges();
  }

  function renderStrokes(): void {
    const box = modal.side.querySelector<HTMLElement>('[data-strokes]');
    if (!box || !draft) return;
    box.innerHTML =
      draft.strokes
        .map(
          (item, index) => `<li><span class="swatch" style="background:${item.kind === 'proteggi' ? 'rgb(26,115,242)' : 'rgb(38,191,51)'}"></span>
            ${escapeHtml(item.id ?? 'nuovo')} · ${item.kind === 'proteggi' ? 'proteggi' : 'leviga solo qui'}, raggio ${formatNumber(item.radiusMm, 1)} mm, ${item.points.length} punti
            <button type="button" class="icon-button" data-remove-stroke="${index}" aria-label="Togli il tratto">×</button></li>`,
        )
        .join('') || '<li class="hint">Nessun tratto: si leviga tutta la presa (spigoli e base esclusi).</li>';
  }

  function renderLocal(): void {
    const box = modal.side.querySelector<HTMLElement>('[data-local]');
    if (!box || !draft || !overview) return;
    box.innerHTML =
      draft.localSmooth
        .map(
          (item, index) => `<li>Liscia in (${item.center.map((v) => formatNumber(v, 1)).join('; ')}) mm, raggio ${formatNumber(item.radiusMm, 1)} mm
            <button type="button" class="icon-button" data-remove-local="${index}" aria-label="Togli">×</button></li>`,
        )
        .join('') || '<li class="hint">Nessuna correzione "liscia qui".</li>';
    viewer?.setCorrections(smoothMarkers(draft));
  }

  function renderMetrics(): void {
    const box = modal.side.querySelector<HTMLElement>('[data-metrics]');
    const notice = modal.side.querySelector<HTMLElement>('[data-notice]');
    if (!box) return;
    const m: HoldSmoothingMetrics | null = outcome?.metrics ?? null;
    if (!m) {
      box.innerHTML = `<dt>Anteprima</dt><dd>${service ? 'calcolo…' : 'preparazione della mesh…'}</dd>`;
      return;
    }
    box.innerHTML = `
      <dt>Spostamento medio</dt><dd>${formatNumber(m.rmsDisplacementFreeMm, 3)} mm <span class="hint">(rms dei vertici liberi)</span></dd>
      <dt>Spostamento massimo</dt><dd>${formatNumber(m.maxDisplacementMm, 2)} mm</dd>
      <dt>Volume</dt><dd>${m.volumeChangePercent >= 0 ? '+' : ''}${formatNumber(m.volumeChangePercent, 2)}% <span class="hint">(${formatNumber(m.volumeAfterMm3 / 1000, 2)} cm³)</span></dd>
      <dt>Vertici fermi</dt><dd>spigoli ${formatNumber(m.edgeVertices)}, base ${formatNumber(m.baseVertices)}${m.maskedVertices ? `, area ${formatNumber(m.maskedVertices)}` : ''} su ${formatNumber(m.vertices)}</dd>
      <dt>Calcolo</dt><dd>${computing ? 'in corso…' : `${formatNumber(outcome?.ms ?? 0, 0)} ms`}${service ? ` <span class="hint">(preparazione ${formatNumber(service.prepareMs, 0)} ms)</span>` : ''}</dd>`;
    if (notice) notice.textContent = m.level > 0 ? m.notice : '';
  }

  function renderChanges(): void {
    const box = modal.side.querySelector<HTMLElement>('[data-changes]');
    if (!box || !overview || !draft) return;
    const changes = draftChanges(overview, draft);
    box.innerHTML = changes.length
      ? `<strong>Modifiche non salvate:</strong><ul>${changes
          .map((item) => `<li>${escapeHtml(item.text)} <span class="effect-chip" data-effect="${item.applies === 'subito' ? 'immediate' : 'rebuild'}">${item.applies === 'subito' ? 'subito' : 'con «Rigenera»'}</span></li>`)
          .join('')}</ul>`
      : 'Nessuna modifica non salvata.';
    const save = modal.side.querySelector<HTMLButtonElement>('[data-act="save"]');
    const discard = modal.side.querySelector<HTMLButtonElement>('[data-act="discard"]');
    if (save) save.disabled = changes.length === 0 || saving;
    if (discard) discard.disabled = changes.length === 0 || saving;
  }

  function updateHint(): void {
    hint.textContent =
      tool === 'leviga' || tool === 'proteggi'
        ? `Pennello "${tool === 'leviga' ? 'leviga solo qui' : 'proteggi qui'}": tasto sinistro dipinge (sfera = raggio vero), destro ruota, rotella zoom.`
        : tool === 'liscia'
          ? 'Clic sul modello per una correzione "liscia qui" (forma della ricostruzione); trascina per ruotare.'
          : view === 'original'
            ? 'Forma della ricostruzione (recon.ply), senza levigatura della presa.'
            : 'Forma levigata come nell\'export. Trascina per ruotare, rotella per lo zoom, tasto destro per spostare.';
  }

  /** Ridisegna il modello: forma (levigata o no), colori, spigoli protetti e area. */
  function refreshModel(): void {
    if (!model || !viewer) return;
    const smoothed = view === 'smoothed' && tool !== 'liscia' && outcome?.positions ? mmToMeters(outcome.positions) : null;
    setBaseShape(model, smoothed, true);
    let look = appearance;
    if (look && draft) look = { ...look, smoothing: draft.glossyIterations, strength: draft.glossyStrength };
    const legend = modal.stage.querySelector<HTMLElement>('[data-legend]');
    if (legend) legend.hidden = colors !== 'displacement';
    if (colors === 'final') {
      applyColorMode(model, 'final', hold.finalColorLinear, look);
    } else if (colors === 'displacement') {
      applyColorMode(model, 'scan', hold.finalColorLinear, null);
      const bins = displacementBins();
      if (bins && legend) {
        legend.innerHTML = DISPLACEMENT_STEPS_MM.map((step, k) => `<span><span class="swatch" style="background:rgb(${DISPLACEMENT_TINTS[k].map((c) => Math.round(c * 255)).join(',')})"></span> ≥ ${formatNumber(step, step < 1 ? 2 : 1)} mm</span>`).join(' ') + ' <span class="hint">(sotto: colori di scansione)</span>';
      }
      if (bins) showVertexTints(model, bins, DISPLACEMENT_TINTS, 0.85);
    } else {
      applyColorMode(model, 'scan', hold.finalColorLinear, null);
      const count = model.zones ? model.zones.positions.length / 3 : 0;
      if (count > 0 && outcome && (showEdges || outcome.area)) {
        const flags = new Uint8Array(count);
        for (let v = 0; v < count; v++) {
          if (showEdges && outcome.edges?.[v]) flags[v] = 1;
          else if (outcome.area?.[v] === 1) flags[v] = 2;
          else if (outcome.area?.[v] === 2) flags[v] = 3;
        }
        showVertexTints(model, flags, [EDGE_TINT, AREA_SMOOTH_TINT, AREA_PROTECT_TINT]);
      }
    }
    viewer.requestRender();
  }

  /** Classi di spostamento per vertice (0 = sotto la prima soglia), dalla forma levigata e da recon.ply. */
  function displacementBins(): Uint8Array | null {
    if (!outcome?.positions || !reconPositions) return null;
    const count = reconPositions.length / 3;
    const bins = new Uint8Array(count);
    for (let v = 0; v < count; v++) {
      const d = Math.hypot(outcome.positions[v * 3] - reconPositions[v * 3], outcome.positions[v * 3 + 1] - reconPositions[v * 3 + 1], outcome.positions[v * 3 + 2] - reconPositions[v * 3 + 2]);
      let bin = 0;
      for (let k = 0; k < DISPLACEMENT_STEPS_MM.length; k++) if (d >= DISPLACEMENT_STEPS_MM[k]) bin = k + 1;
      bins[v] = bin;
    }
    return bins;
  }

  /** Chiede la levigatura della bozza al worker (vince l'ultima richiesta). */
  function requestSmoothing(): void {
    if (!service || !draft) return;
    computing = true;
    renderMetrics();
    const strokes = stroke ? [...draft.strokes, { ...stroke }] : draft.strokes;
    service
      .smooth({ level: draft.level, edgeSensitivity: draft.edgeSensitivity, strokes, withEdges: true })
      .then((result) => {
        if (!result || modal.isClosed) return;
        outcome = result;
        computing = false;
        renderMetrics();
        refreshModel();
      })
      .catch((error) => {
        computing = false;
        modal.setMessage(`Levigatura non calcolata: ${errorText(error)}`, 'error');
      });
  }

  function setView(next: View): void {
    view = next;
    for (const radio of modal.stage.querySelectorAll<HTMLInputElement>('input[name="smooth-view"]')) radio.checked = radio.value === next;
    updateHint();
    refreshModel();
  }

  function selectTool(next: Tool): void {
    tool = next;
    for (const button of modal.side.querySelectorAll<HTMLButtonElement>('[data-tool]')) button.setAttribute('aria-pressed', String(button.dataset.tool === next));
    viewer?.setPaintMode(next === 'leviga' || next === 'proteggi');
    if (next !== 'leviga' && next !== 'proteggi') viewer?.setCursor(null);
    updateHint();
    refreshModel();
  }

  function onStroke(phase: 'start' | 'move' | 'end', hit: TriangleHit | null): void {
    if ((tool !== 'leviga' && tool !== 'proteggi') || !draft) return;
    if (phase === 'start') stroke = { kind: tool, radiusMm: brushRadius, points: [] };
    if (!stroke) return;
    if (phase === 'end') {
      if (stroke.points.length > 0) draft.strokes.push({ kind: stroke.kind, radiusMm: stroke.radiusMm, points: stroke.points });
      stroke = null;
      renderStrokes();
      renderChanges();
      requestSmoothing();
      return;
    }
    if (!hit) return;
    const point = viewToHoldMm({ x: hit.point[0], y: hit.point[1], z: hit.point[2] });
    const last = stroke.points[stroke.points.length - 1];
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1], point[2] - last[2]) >= stroke.radiusMm * 0.3) {
      stroke.points.push(point.map((value) => Math.round(value * 100) / 100));
      if (stroke.points.length % 4 === 1) requestSmoothing();
    }
  }

  function onHover(hit: TriangleHit | null): void {
    if (tool !== 'leviga' && tool !== 'proteggi') return;
    viewer?.setCursor(hit ? hit.point : null, brushRadius, tool === 'leviga' ? 0x26bf33 : 0x1a73f2);
  }

  function onPick(point: [number, number, number] | null): void {
    if (tool !== 'liscia' || !draft || !overview) return;
    if (!point) {
      modal.setMessage('Clic fuori dal modello: indica un punto sulla presa.', 'error');
      return;
    }
    const limits = overview.localSmooth;
    if (draft.localSmooth.length + limits.fillCorrections >= limits.maxCorrections) {
      modal.setMessage(`Al più ${limits.maxCorrections} correzioni locali per presa (comprese le ${limits.fillCorrections} "riempi qui").`, 'error');
      return;
    }
    draft.localSmooth.push({ center: point.map((value) => Math.round(value * 100) / 100), radiusMm: Math.round(smoothRadius * 100) / 100 });
    modal.setMessage('"Liscia qui" aggiunta (non ancora salvata): vale dopo "Salva" e "Rigenera la presa".');
    renderLocal();
    renderChanges();
  }

  async function save(): Promise<void> {
    if (!overview || !draft || saving) return;
    const patch = draftPatch(overview, draft);
    if (Object.keys(patch).length === 0) return;
    if (ctx.busy()) {
      modal.setMessage('C\'è un lavoro in corso sulla sessione: attendi la fine prima di salvare.', 'error');
      return;
    }
    const changes = draftChanges(overview, draft);
    saving = true;
    renderChanges();
    modal.setLoading('Salvataggio…');
    try {
      overview = await api.patchSmoothing(ctx.sessionId, hold.id, patch);
      draft = draftFrom(overview);
      const immediate = changes.some((item) => item.applies === 'subito');
      const rebuild = changes.some((item) => item.applies === 'rigenera');
      modal.setLoading(immediate ? 'Aggiornamento del dettaglio e dell\'anteprima…' : 'Aggiornamento del dettaglio…');
      const updated = await ctx.changed(immediate ? 'shape' : 'pending');
      if (updated) hold = updated;
      renderPendingStatus(modal, hold);
      modal.setMessage(
        [immediate ? 'Salvato: levigatura applicata subito ad anteprima ed export.' : 'Salvato.', rebuild ? 'Le messe a punto della ricostruzione valgono dopo «Rigenera la presa».' : '']
          .filter(Boolean)
          .join(' '),
      );
      if (immediate && ctx.glossyEnabled) await loadAppearance();
    } catch (error) {
      modal.setMessage(errorText(error), 'error');
    } finally {
      saving = false;
      modal.setLoading(null);
      renderSide();
      requestSmoothing();
    }
  }

  function readNumber(field: HTMLInputElement, min: number, max: number, integer: boolean, label: string): number | null {
    const value = parseDecimal(field.value);
    if (value === null || Number.isNaN(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      modal.setMessage(`${label}: indica ${integer ? 'un intero' : 'un numero'} tra ${formatNumber(min, integer ? 0 : 1)} e ${formatNumber(max, 0)}.`, 'error');
      return null;
    }
    modal.setMessage('');
    return value;
  }

  modal.side.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const toolButton = target.closest<HTMLButtonElement>('[data-tool]');
    if (toolButton) {
      selectTool(toolButton.dataset.tool as Tool);
      return;
    }
    const removeStroke = target.closest<HTMLButtonElement>('[data-remove-stroke]');
    if (removeStroke && draft) {
      draft.strokes.splice(Number(removeStroke.dataset.removeStroke), 1);
      renderStrokes();
      renderChanges();
      requestSmoothing();
      return;
    }
    const removeLocal = target.closest<HTMLButtonElement>('[data-remove-local]');
    if (removeLocal && draft) {
      draft.localSmooth.splice(Number(removeLocal.dataset.removeLocal), 1);
      renderLocal();
      renderChanges();
      return;
    }
    const action = target.closest<HTMLButtonElement>('[data-act]')?.dataset.act;
    if (!draft || !overview) return;
    switch (action) {
      case 'undo-stroke': {
        const last = draft.strokes.map((item) => !item.id).lastIndexOf(true);
        if (last >= 0) draft.strokes.splice(last, 1);
        else modal.setMessage('Nessun tratto nuovo da annullare (i tratti salvati si tolgono con ×).');
        renderStrokes();
        renderChanges();
        requestSmoothing();
        break;
      }
      case 'clear-strokes':
        draft.strokes = [];
        renderStrokes();
        renderChanges();
        requestSmoothing();
        break;
      case 'discard':
        draft = draftFrom(overview);
        renderSide();
        requestSmoothing();
        break;
      case 'save':
        void save();
        break;
    }
  });

  modal.side.addEventListener('input', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.dataset.field === 'sensitivity' && draft) {
      draft.edgeSensitivity = Number(target.value);
      const text = modal.side.querySelector<HTMLElement>('[data-sensitivity-text]');
      if (text) text.textContent = describeSensitivity(draft.edgeSensitivity);
      requestSmoothing();
      renderChanges();
    }
  });

  modal.side.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (!draft || !overview) return;
    switch (target.dataset.field) {
      case 'show-edges':
        showEdges = (target as HTMLInputElement).checked;
        if (showEdges && colors !== 'scan') {
          colors = 'scan';
          for (const radio of modal.stage.querySelectorAll<HTMLInputElement>('input[name="smooth-colors"]')) radio.checked = radio.value === 'scan';
        }
        refreshModel();
        break;
      case 'brush-radius': {
        const value = readNumber(target as HTMLInputElement, SMOOTHING_MASK_LIMITS.minRadiusMm, SMOOTHING_MASK_LIMITS.maxRadiusMm, false, 'Raggio del pennello');
        if (value !== null) brushRadius = value;
        break;
      }
      case 'smooth-radius': {
        const value = readNumber(target as HTMLInputElement, overview.localSmooth.minRadiusMm, overview.localSmooth.maxRadiusMm, false, 'Raggio di "liscia qui"');
        if (value !== null) smoothRadius = value;
        break;
      }
      case 'recon': {
        const value = readNumber(target as HTMLInputElement, 0, overview.reconstruction.maxIterations, true, 'Iterazioni della levigatura della ricostruzione');
        if (value !== null) draft.reconIterations = value;
        else target.value = String(draft.reconIterations);
        renderChanges();
        break;
      }
      case 'glossy': {
        const value = readNumber(target as HTMLInputElement, 0, MAX_GLOSSY_SMOOTHING, true, 'Passate della levigatura della zona lucida');
        if (value !== null) draft.glossyIterations = value;
        else target.value = String(draft.glossyIterations);
        if (colors !== 'final') setColors('final');
        else refreshModel();
        renderChanges();
        break;
      }
      case 'glossy-strength':
        draft.glossyStrength = target.value === 'forte' ? 'forte' : 'normale';
        if (colors !== 'final') setColors('final');
        else refreshModel();
        renderChanges();
        break;
    }
  });

  function setColors(next: Colors): void {
    colors = next;
    for (const radio of modal.stage.querySelectorAll<HTMLInputElement>('input[name="smooth-colors"]')) radio.checked = radio.value === next;
    refreshModel();
  }

  modal.stage.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.name === 'smooth-view') setView(target.value as View);
    if (target.name === 'smooth-colors') setColors(target.value as Colors);
  });
  modal.stage.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('[data-act="fit"]')) viewer?.fit();
  });

  async function loadAppearance(): Promise<void> {
    try {
      const zones = ctx.glossyEnabled ? (zonesInfo = await api.zones(ctx.sessionId, hold.id)) : null;
      appearance = await finalAppearance(ctx.sessionId, hold, zones);
      if (!appearance && hold.photoTransfers) appearance = mergeAppearance(null, null);
    } catch {
      appearance = null;
    }
  }

  void (async () => {
    try {
      const [loadedOverview, mesh, opened] = await Promise.all([
        api.smoothing(ctx.sessionId, hold.id, false),
        api.reconMesh(ctx.sessionId, hold.id),
        openModalViewer(viewerBox, ctx.sessionId, hold),
        loadAppearance(),
      ]);
      if (modal.isClosed) {
        opened.viewer.dispose();
        return;
      }
      overview = loadedOverview;
      draft = draftFrom(overview);
      viewer = opened.viewer;
      model = opened.model;
      modal.onDispose(() => viewer?.dispose());
      viewer.onStroke = onStroke;
      viewer.onHover = onHover;
      viewer.onPick = onPick;
      if (mesh.vertexCount * 3 !== (model.meshes[0]?.geometry.getAttribute('position').count ?? 0) * 3) {
        modal.setMessage('Il modello del visualizzatore non corrisponde alla ricostruzione: ricarica la pagina.', 'error');
      }
      modal.setLoading('Preparazione della levigatura…');
      const decoded = reconMeshFrom(mesh);
      reconPositions = decoded.positions.slice();
      service = new HoldSmoothingService(decoded);
      modal.onDispose(() => service?.dispose());
      renderSide();
      updateHint();
      await service.whenReady();
      modal.setLoading(null);
      requestSmoothing();
    } catch (error) {
      modal.setLoading(null);
      modal.side.innerHTML = '';
      modal.setMessage(`Levigature non disponibili: ${errorText(error)}`, 'error');
    }
  })();

  return modal;
}
