/**
 * Modale "Gomma": si dipinge sul modello 3D e i triangoli sotto il pennello spariscono subito (anteprima); la
 * cancellazione vera la fa "Rigenera la presa", che toglie i punti della scansione dentro i tratti e richiude la
 * superficie. I tratti sono messe a punto: dopo "Salva" compaiono nell'elenco del dettaglio.
 * Precisione: raggio regolabile (anche molto piccolo), sfera del cursore del raggio vero, annulla dell'ultimo tratto
 * (Ctrl+Z), elenco dei tratti, vista delle parti ricostruite.
 */
import { api } from '../api/client';
import type { HoldSummary } from '../api/types';
import { errorText, escapeHtml } from '../dom';
import { formatNumber } from '../format';
import { parseDecimal } from '../holds/review';
import { reconMeshFrom, type ReconMesh } from '../holds/smoothingService';
import { ERASER_LIMITS, eraserPreviewTriangles, trianglesInStrokes, type BrushStroke } from '../holds/strokes';
import { viewToHoldMm } from '../holds/viewFrame';
import { applyColorMode, setHiddenTriangles, type HoldViewer, type LoadedHold, type TriangleHit } from '../holds/viewer';
import { Modal, typingInField } from '../ui/modal';
import { openModalViewer, renderPendingStatus, sectionHead, type HoldModalContext } from './holdModals';
import { EraserDraft, eraserRadiusFromSlider, eraserSliderFromRadius } from '../holds/eraserDraft';

type Mode = 'scan' | 'reconstructed';

/** Apre il modale "Gomma". */
export function openEraserModal(ctx: HoldModalContext): Modal {
  let hold: HoldSummary = ctx.hold;
  const draft = new EraserDraft(hold.settings?.eraserStrokes ?? [], hold.reconstructedWith?.eraserStrokes ?? []);
  let viewer: HoldViewer | null = null;
  let model: LoadedHold | null = null;
  let mesh: ReconMesh | null = null;
  let mode: Mode = 'scan';
  let painting = true;
  let radius = 2;
  let stroke: BrushStroke | null = null;
  let baseHidden: Uint8Array | null = null;
  let liveFrame = 0;
  let saving = false;
  let previewMs = 0;

  const modal = new Modal({
    title: `Gomma — ${hold.name}`,
    className: 'modal-eraser',
    unsaved: () => (draft.dirty ? `Tratti della gomma non salvati: ${draft.changeText()}.` : null),
  });
  renderPendingStatus(modal, hold);

  modal.stage.innerHTML = `
    <div class="modal-toolbar">
      <div class="group" role="radiogroup" aria-label="Colori">
        <label class="inline"><input type="radio" name="eraser-mode" value="scan" checked /> Colori di scansione</label>
        <label class="inline"><input type="radio" name="eraser-mode" value="reconstructed" /> Parti ricostruite</label>
      </div>
      <label class="inline"><input type="checkbox" data-field="paint" checked /> Pennello attivo (sinistro dipinge, destro ruota)</label>
      <button type="button" data-act="fit">Adatta</button>
    </div>
    <div class="modal-viewer hold-viewer" data-viewer></div>
    <p class="hint" data-hint></p>`;
  const viewerBox = modal.stage.querySelector<HTMLElement>('[data-viewer]')!;
  const hint = modal.stage.querySelector<HTMLElement>('[data-hint]')!;

  modal.side.innerHTML = `
    <section class="modal-section">
      ${sectionHead('Gomma', 'rebuild', 'richiede «Rigenera la presa»')}
      <p class="hint">Dipingi sulle parti da togliere (scarti della scansione, pezzi di muro, frammenti): spariscono subito
        dall'anteprima. La cancellazione vera avviene con «Rigenera la presa», che toglie i punti della scansione dentro i
        tratti e <strong>richiude la superficie</strong>: il risultato può differire un poco dall'anteprima.</p>
      <label>Raggio del pennello: <strong data-radius-text></strong>
        <input type="range" min="0" max="1000" step="1" data-field="radius-slider" aria-label="Raggio del pennello" /></label>
      <div class="row">
        <label>mm <input data-field="radius" inputmode="decimal" size="5" /></label>
        <span class="hint">da ${formatNumber(ERASER_LIMITS.minRadiusMm, 1)} a ${ERASER_LIMITS.maxRadiusMm} mm · tasti [ e ] per cambiarlo</span>
      </div>
      <p class="hint">La sfera rossa sul modello ha il raggio vero del pennello: dove taglia la superficie si vede cosa toglie.</p>
      <div class="row">
        <button type="button" data-act="undo">Annulla l'ultimo tratto (Ctrl+Z)</button>
        <button type="button" data-act="clear-new">Togli i tratti nuovi</button>
      </div>
      <h4>Tratti</h4>
      <ol class="stroke-list" data-strokes></ol>
      <p class="hint warning">Dopo «Rigenera la presa» le zone grip/lucido salvate non valgono più (la forma cambia): vanno rifatte nel pannello "Finitura".</p>
      <p class="hint" data-preview-info></p>
    </section>
    <footer class="modal-foot">
      <div class="hint" data-changes></div>
      <div class="row end">
        <button type="button" data-act="discard">Scarta le modifiche</button>
        <button type="button" class="primary" data-act="save">Salva i tratti</button>
      </div>
    </footer>`;

  function renderRadius(): void {
    const text = modal.side.querySelector<HTMLElement>('[data-radius-text]');
    const slider = modal.side.querySelector<HTMLInputElement>('[data-field="radius-slider"]');
    const field = modal.side.querySelector<HTMLInputElement>('[data-field="radius"]');
    if (text) text.textContent = `${formatNumber(radius, radius < 1 ? 2 : 1)} mm`;
    if (slider) slider.value = String(eraserSliderFromRadius(radius));
    if (field && document.activeElement !== field) field.value = formatNumber(radius, radius < 1 ? 2 : 1);
  }

  function renderList(): void {
    const box = modal.side.querySelector<HTMLElement>('[data-strokes]');
    if (box) {
      const items = draft.items();
      box.innerHTML =
        items
          .map(
            (item, index) => `<li data-state="${item.state}">
              <span>${escapeHtml(item.stroke.id ?? `nuovo ${index + 1}`)} · raggio ${formatNumber(item.stroke.radiusMm, item.stroke.radiusMm < 1 ? 2 : 1)} mm, ${item.stroke.points.length} punti
                <span class="effect-chip" data-effect="${item.state === 'applicato' ? 'immediate' : 'rebuild'}">${escapeHtml(item.label)}</span></span>
              <button type="button" class="icon-button" data-remove="${index}" aria-label="Togli il tratto">×</button></li>`,
          )
          .join('') || '<li class="hint">Nessun tratto.</li>';
      const removedApplied = draft.removedApplied();
      if (removedApplied.length > 0) {
        box.insertAdjacentHTML(
          'beforeend',
          `<li class="hint">Tolti ${escapeHtml(removedApplied.join(', '))}, già applicati: le parti tornano con «Rigenera la presa» (l'anteprima non le può mostrare).</li>`,
        );
      }
    }
    const changes = modal.side.querySelector<HTMLElement>('[data-changes]');
    if (changes) changes.innerHTML = draft.dirty ? `<strong>Non salvato:</strong> ${escapeHtml(draft.changeText())}.` : 'Nessuna modifica non salvata.';
    const save = modal.side.querySelector<HTMLButtonElement>('[data-act="save"]');
    const discard = modal.side.querySelector<HTMLButtonElement>('[data-act="discard"]');
    const undo = modal.side.querySelector<HTMLButtonElement>('[data-act="undo"]');
    if (save) save.disabled = !draft.dirty || saving;
    if (discard) discard.disabled = !draft.dirty || saving;
    if (undo) undo.disabled = !draft.canUndo;
  }

  function updateHint(): void {
    hint.textContent = painting
      ? 'Tasto sinistro: dipingi (i triangoli spariscono subito). Destro: ruota. Rotella: zoom. Ctrl+Z annulla l\'ultimo tratto.'
      : 'Pennello spento: sinistro ruota, destro sposta, rotella zoom.';
    if (mode === 'reconstructed') hint.textContent += ' Viola: superficie richiusa dopo la gomma; blu: forme dalla foto; arancio: parti ricostruite.';
  }

  /** Triangoli nascosti dai tratti non ancora applicati (calcolo completo). */
  function recomputePreview(): void {
    if (!mesh) return;
    const started = performance.now();
    const strokes = draft.previewStrokes();
    baseHidden = strokes.length > 0 ? eraserPreviewTriangles(mesh.positions, mesh.triangles, strokes) : null;
    previewMs = performance.now() - started;
    const info = modal.side.querySelector<HTMLElement>('[data-preview-info]');
    if (info) {
      const count = baseHidden ? baseHidden.reduce((sum, value) => sum + value, 0) : 0;
      info.textContent = `Anteprima: ${formatNumber(count)} triangoli tolti su ${formatNumber(mesh.triangles.length / 3)} (calcolo ${formatNumber(previewMs, 0)} ms).`;
    }
    showModel(baseHidden);
  }

  function showModel(hidden: Uint8Array | null): void {
    if (!model || !viewer) return;
    setHiddenTriangles(model, hidden);
    applyColorMode(model, mode, hold.finalColorLinear, null);
    viewer.requestRender();
  }

  /** Anteprima veloce durante il tratto: solo i triangoli del tratto in corso, uniti a quelli già nascosti. */
  function liveUpdate(): void {
    if (liveFrame || !mesh) return;
    liveFrame = requestAnimationFrame(() => {
      liveFrame = 0;
      if (!stroke || !mesh || stroke.points.length === 0) return;
      const live = trianglesInStrokes(mesh.positions, mesh.triangles, [stroke]);
      if (baseHidden) for (let t = 0; t < live.length; t++) live[t] |= baseHidden[t];
      showModel(live);
    });
  }

  function onStroke(phase: 'start' | 'move' | 'end', hit: TriangleHit | null): void {
    if (phase === 'start') stroke = { radiusMm: radius, points: [] };
    if (!stroke) return;
    if (phase === 'end') {
      const done = stroke;
      stroke = null;
      if (done.points.length > 0) {
        const problem = draft.add(done);
        if (problem) modal.setMessage(problem, 'error');
      }
      renderList();
      recomputePreview();
      return;
    }
    if (!hit) return;
    const point = viewToHoldMm({ x: hit.point[0], y: hit.point[1], z: hit.point[2] });
    const last = stroke.points[stroke.points.length - 1];
    if (stroke.points.length >= ERASER_LIMITS.maxPointsPerStroke) return;
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1], point[2] - last[2]) >= Math.max(0.05, stroke.radiusMm * 0.3)) {
      stroke.points.push(point);
      liveUpdate();
    }
  }

  function onHover(hit: TriangleHit | null): void {
    viewer?.setCursor(painting && hit ? hit.point : null, radius, 0xff3b30);
  }

  function setRadius(value: number): void {
    radius = Math.min(ERASER_LIMITS.maxRadiusMm, Math.max(ERASER_LIMITS.minRadiusMm, Math.round(value * 100) / 100));
    renderRadius();
  }

  function undo(): void {
    if (!draft.undo()) {
      modal.setMessage('Niente da annullare.');
      return;
    }
    modal.setMessage('');
    renderList();
    recomputePreview();
  }

  async function save(): Promise<void> {
    if (!draft.dirty || saving) return;
    if (ctx.busy()) {
      modal.setMessage('C\'è un lavoro in corso sulla sessione: attendi la fine prima di salvare.', 'error');
      return;
    }
    saving = true;
    modal.setLoading('Salvataggio dei tratti…');
    try {
      const updated = await api.patchHold(ctx.sessionId, hold.id, { eraser: draft.patch() });
      const fresh = (await ctx.changed('pending')) ?? updated;
      if (fresh) hold = fresh;
      draft.reset(hold.settings?.eraserStrokes ?? [], hold.reconstructedWith?.eraserStrokes ?? []);
      renderPendingStatus(modal, hold);
      modal.setMessage('Tratti salvati: compaiono tra le messe a punto e si applicano con «Rigenera la presa» (barra del dettaglio).');
    } catch (error) {
      modal.setMessage(errorText(error), 'error');
    } finally {
      saving = false;
      modal.setLoading(null);
      renderList();
      recomputePreview();
    }
  }

  modal.side.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const remove = target.closest<HTMLButtonElement>('[data-remove]');
    if (remove) {
      draft.remove(Number(remove.dataset.remove));
      renderList();
      recomputePreview();
      return;
    }
    switch (target.closest<HTMLButtonElement>('[data-act]')?.dataset.act) {
      case 'undo':
        undo();
        break;
      case 'clear-new':
        draft.clearNew();
        renderList();
        recomputePreview();
        break;
      case 'discard':
        draft.reset(hold.settings?.eraserStrokes ?? [], hold.reconstructedWith?.eraserStrokes ?? []);
        renderList();
        recomputePreview();
        break;
      case 'save':
        void save();
        break;
    }
  });
  modal.side.addEventListener('input', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.dataset.field === 'radius-slider') setRadius(eraserRadiusFromSlider(Number(target.value)));
  });
  modal.side.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.dataset.field !== 'radius') return;
    const value = parseDecimal(target.value);
    if (value === null || Number.isNaN(value) || value < ERASER_LIMITS.minRadiusMm || value > ERASER_LIMITS.maxRadiusMm) {
      modal.setMessage(`Raggio: indica un numero tra ${formatNumber(ERASER_LIMITS.minRadiusMm, 1)} e ${ERASER_LIMITS.maxRadiusMm} mm.`, 'error');
      renderRadius();
      return;
    }
    modal.setMessage('');
    setRadius(value);
  });
  modal.stage.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.name === 'eraser-mode') {
      mode = target.value as Mode;
      updateHint();
      showModel(baseHidden);
    }
    if (target.dataset.field === 'paint') {
      painting = target.checked;
      viewer?.setPaintMode(painting);
      if (!painting) viewer?.setCursor(null);
      updateHint();
    }
  });
  modal.stage.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('[data-act="fit"]')) viewer?.fit();
  });
  modal.onShortcut = (event) => {
    if (typingInField(event)) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      undo();
    } else if (event.key === '[' || event.key === ']') {
      event.preventDefault();
      setRadius(event.key === '[' ? radius / 1.25 : radius * 1.25);
    }
  };
  modal.onDispose(() => cancelAnimationFrame(liveFrame));

  renderRadius();
  renderList();
  updateHint();
  modal.setLoading('Caricamento del modello…');
  void (async () => {
    try {
      const [response, opened] = await Promise.all([api.reconMesh(ctx.sessionId, hold.id), openModalViewer(viewerBox, ctx.sessionId, hold)]);
      if (modal.isClosed) {
        opened.viewer.dispose();
        return;
      }
      mesh = reconMeshFrom(response);
      viewer = opened.viewer;
      model = opened.model;
      modal.onDispose(() => viewer?.dispose());
      viewer.onStroke = onStroke;
      viewer.onHover = onHover;
      viewer.setPaintMode(painting);
      recomputePreview();
    } catch (error) {
      modal.setMessage(`Modello non disponibile: ${errorText(error)}`, 'error');
    } finally {
      modal.setLoading(null);
    }
  })();

  return modal;
}
