import { api } from '../api/client';
import type { JobInfo, PanelDocument, PointMm, RegionsDocument, SessionDetail } from '../api/types';
import { errorText, escapeHtml, required, showMessage } from '../dom';
import { buildNotices, describeStage, formatNumber } from '../format';
import { autoMergeNotices, describeAutoMerge, operationMessage } from '../identify/autoMerge';
import { cellIndex, panelToCell, type RasterGrid } from '../identify/coords';
import {
  addRequest,
  cornersRequest,
  deleteRequest,
  mergeRequest,
  recomputeRequest,
  scaleMeasureRequest,
  splitRequest,
  type Built,
  type PanelCorrectionBody,
  type RegionOperationBody,
} from '../identify/requests';
import { TopView, type Layers } from '../identify/topView';
import { JOB_FINISHED_EVENT } from '../jobBar';
import { readOptionalNumber } from './newSessionScreen';
import { routeHash } from '../router';

/** Strumenti della vista dall'alto. */
type Tool = 'select' | 'split' | 'add' | 'corners' | 'measure';

const toolHints: Record<Tool, string> = {
  select: 'Clic: seleziona una regione (Maiusc o Ctrl per aggiungerne altre). Trascina per spostare la vista, rotella per lo zoom.',
  split: 'Dividi: clic per i punti della spezzata attraverso la regione selezionata; Invio o doppio clic per applicare, Esc per annullare.',
  add: 'Aggiungi: clic per i vertici del poligono; Invio o doppio clic per applicare, Esc per annullare. Le regioni racchiuse quasi per intero (90%) vengono incorporate.',
  corners: 'Angoli del pannello: clic sui quattro angoli del pannello, in qualsiasi ordine; poi "Applica angoli".',
  measure: 'Misura di scala: clic su due punti di cui conosci la distanza reale; poi indica la distanza e "Applica misura".',
};

const toolColors: Record<Tool, string> = {
  select: '#ffffff',
  split: '#ff4d4d',
  add: '#4dd2ff',
  corners: '#ffd23f',
  measure: '#7dff7a',
};

/** Stato dell'Identificazione caricato dal server. */
interface Loaded {
  detail: SessionDetail;
  panel: PanelDocument;
  regions: RegionsDocument;
  labels: Uint16Array;
  grid: RasterGrid;
}

/**
 * Schermata Identificazione (§9.1): vista dall'alto con livelli, avvisi, strumenti del §6.6 salvati subito sul server,
 * correzione del rettangolo del pannello, misura di scala, impostazioni della sessione.
 */
export function showIdentifyScreen(root: HTMLElement, sessionId: string, onJobStarted: () => void): () => void {
  root.innerHTML = `
    <section class="identify">
      <header class="screen-header compact">
        <div>
          <p class="eyebrow"><a href="${routeHash({ screen: 'sessions' })}">Sessioni</a> › Identificazione</p>
          <h1 data-title>Sessione</h1>
        </div>
        <p class="message" data-message hidden></p>
      </header>
      <div class="identify-body">
        <div class="viewer-column">
          <div class="toolbar" role="toolbar" aria-label="Strumenti">
            <div class="group" data-tools>
              <button type="button" data-tool="select" aria-pressed="true">Seleziona</button>
              <button type="button" data-tool="split">Dividi</button>
              <button type="button" data-tool="add">Aggiungi</button>
              <button type="button" data-tool="corners">Angoli pannello</button>
              <button type="button" data-tool="measure">Misura scala</button>
            </div>
            <div class="group">
              <button type="button" data-action="merge">Unisci</button>
              <button type="button" data-action="delete">Elimina</button>
              <button type="button" data-action="undo">Annulla</button>
            </div>
            <div class="group layers">
              <label><input type="checkbox" data-layer="photo" checked /> Foto</label>
              <label><input type="checkbox" data-layer="relief" /> Rilievo</label>
              <label><input type="checkbox" data-layer="regions" checked /> Regioni</label>
              <button type="button" data-action="fit">Adatta</button>
            </div>
          </div>
          <div class="viewer" data-viewer></div>
          <div class="statusline"><span data-hint></span><span data-cursor></span></div>
        </div>
        <aside class="side" data-side>
          <section class="card" data-analysis-card></section>
          <section class="card" data-draft-card hidden></section>
          <section class="card"><h2>Avvisi</h2><ul class="notices" data-notices><li>—</li></ul></section>
          <section class="card"><h2>Selezione</h2><div data-selection>Nessuna regione selezionata.</div></section>
          <section class="card" data-settings-card></section>
          <section class="card">
            <details>
              <summary>Ricalcola le regioni</summary>
              <p class="hint">Riesegue l'identificazione automatica con nuovi parametri: le modifiche manuali vengono sostituite (restano annullabili).</p>
              <p class="hint" data-recompute-glossy hidden>Prese lucide attive: le regioni separate da un buco senza dati racchiuso quasi solo da regioni
                vengono unite in una sola, segnata "da verificare".</p>
              <div class="row">
                <label>Sporgenza minima (mm) <input data-recompute="minHeightMm" inputmode="decimal" /></label>
                <label>Area minima (mm²) <input data-recompute="minAreaMm2" inputmode="decimal" /></label>
                <label>Apertura (mm) <input data-recompute="openingMm" inputmode="decimal" /></label>
              </div>
              <button type="button" data-action="recompute">Ricalcola…</button>
            </details>
          </section>
          <section class="card">
            <h2>Regioni</h2>
            <ol class="region-list" data-region-list></ol>
          </section>
          <section class="card">
            <button type="button" class="primary wide" data-action="confirm" disabled>Conferma e dividi</button>
            <p class="hint">Estrae e ricostruisce le prese delle regioni nuove o cambiate, poi apre la schermata Prese.
              Le prese già ricostruite di regioni non cambiate restano come sono.</p>
            <p><a href="${routeHash({ screen: 'holds', sessionId, holdId: null })}" data-holds-link hidden>Vai alle prese →</a></p>
          </section>
        </aside>
      </div>
    </section>`;

  const message = required<HTMLElement>(root, '[data-message]');
  const title = required<HTMLElement>(root, '[data-title]');
  const hint = required<HTMLElement>(root, '[data-hint]');
  const cursor = required<HTMLElement>(root, '[data-cursor]');
  const analysisCard = required<HTMLElement>(root, '[data-analysis-card]');
  const draftCard = required<HTMLElement>(root, '[data-draft-card]');
  const noticesList = required<HTMLElement>(root, '[data-notices]');
  const selectionBox = required<HTMLElement>(root, '[data-selection]');
  const settingsCard = required<HTMLElement>(root, '[data-settings-card]');
  const regionList = required<HTMLElement>(root, '[data-region-list]');

  let state: Loaded | null = null;
  let detail: SessionDetail | null = null;
  let tool: Tool = 'select';
  let draft: PointMm[] = [];
  let selected = new Set<number>();
  let busy = false;
  let imagesVersion = '';
  let disposed = false;
  const layers: Layers = { photo: true, relief: false, regions: true };

  const view = new TopView(required(root, '[data-viewer]'), {
    onClick: (point, event) => onViewClick(point, event),
    onDoubleClick: () => void finishDraft(),
    onHover: (point) => describeCursor(point),
  });

  function grid(): RasterGrid | null {
    return state?.grid ?? null;
  }

  function regionAt(point: PointMm): number {
    const g = grid();
    if (!g || !state) return 0;
    const cell = panelToCell(g, point);
    return cell ? state.labels[cellIndex(g, cell)] : 0;
  }

  function describeCursor(point: PointMm | null): void {
    if (!point || !state) {
      cursor.textContent = '';
      return;
    }
    const id = regionAt(point);
    cursor.textContent = `X ${formatNumber(point.x, 1)} mm, Y ${formatNumber(point.y, 1)} mm${id ? ` · regione ${id}` : ''}`;
  }

  async function load(): Promise<void> {
    try {
      const loadedDetail = await api.getSession(sessionId);
      // La schermata può essere stata lasciata nel frattempo (ad esempio con "Conferma e dividi").
      if (disposed) return;
      detail = loadedDetail;
      title.textContent = detail.session.name;
      renderAnalysisCard();
      renderSettings();
      const analysis = detail.analysis;
      if (!analysis) {
        state = null;
        noticesList.innerHTML = detail.warnings.map((text) => `<li data-level="warning">${escapeHtml(text)}</li>`).join('') || '<li>—</li>';
        renderAll();
        return;
      }
      const stageVersion = detail.session.stages.analysis?.updatedAt ?? '';
      const [panel, regions, labels] = await Promise.all([
        api.analysisJson<PanelDocument>(sessionId, 'panel.json', stageVersion),
        api.analysisJson<RegionsDocument>(sessionId, 'regions.json', analysis.revision),
        api.labels(sessionId, `${stageVersion}-${analysis.revision}`),
      ]);
      const newGrid: RasterGrid = { width: panel.rasterWidth, height: panel.rasterHeight, cellMm: panel.cellMm };
      if (labels.length !== newGrid.width * newGrid.height) {
        throw new Error('Le etichette non corrispondono al raster: riesegui l\'analisi.');
      }
      if (disposed) return;
      state = { detail, panel, regions, labels, grid: newGrid };
      view.setGrid(newGrid);
      if (imagesVersion !== stageVersion) {
        imagesVersion = stageVersion;
        const [photo, relief] = await Promise.all([
          loadImage(api.analysisUrl(sessionId, 'orthophoto.png', stageVersion)),
          loadImage(api.analysisUrl(sessionId, 'hillshade.png', stageVersion)),
        ]);
        if (disposed) return;
        view.setImages(photo, relief);
      }
      selected =new Set([...selected].filter((id) => regions.regions.some((region) => region.id === id)));
      fillRecomputeForm();
      renderSettings();
      renderAll();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  function renderAll(): void {
    if (disposed) return;
    renderNotices();
    renderSelection();
    renderRegionList();
    renderToolbar();
    if (state) {
      view.setLabels(state.labels, state.regions.regions, selected);
    }
    updateDraft();
  }

  function renderAnalysisCard(): void {
    if (!detail) return;
    const stage = detail.session.stages.analysis;
    const correction = detail.session.parameters.panelCorrection;
    const canRun = !detail.busy && stage?.state !== 'running';
    const label = stage?.state === 'completed' ? 'Riesegui analisi' : 'Avvia analisi';
    analysisCard.innerHTML = `
      <h2>Analisi</h2>
      <p><span class="stage" data-state="${escapeHtml(stage?.state ?? 'notRun')}">${escapeHtml(detail.busy ? 'in elaborazione' : describeStage(stage?.state))}</span>
      ${stage?.message ? `<span class="hint">${escapeHtml(stage.message)}</span>` : ''}</p>
      ${stage?.state === 'stale' ? '<p class="hint warning">Le impostazioni sono cambiate: riesegui l\'analisi (sostituisce le modifiche manuali alle regioni).</p>' : ''}
      <div class="row">
        <button type="button" data-action="analyze" ${canRun ? '' : 'disabled'}>${label}</button>
        ${correction?.cornersFile ? '<button type="button" data-action="reset-corners">Rettangolo automatico</button>' : ''}
        ${correction?.scaleMeasure ? '<button type="button" data-action="reset-scale">Scala dai lati</button>' : ''}
      </div>`;
  }

  function renderSettings(): void {
    if (!detail) return;
    const { session } = detail;
    const panel = state?.panel;
    const alternative =
      panel && panel.scaleSource !== 'misuraUtente'
        ? `Dal lato ${session.parameters.scaleFrom === 'long' ? 'corto' : 'lungo'} la scala sarebbe ${formatNumber(panel.alternativeMmPerUnit, 4)} mm/unità (${panel.alternativeScaleDifferencePercent >= 0 ? '+' : ''}${formatNumber(panel.alternativeScaleDifferencePercent, 1)}%).`
        : panel
          ? 'La scala viene dalla misura tra due punti, che ha la precedenza sui lati.'
          : '';
    settingsCard.innerHTML = `
      <h2>Impostazioni della sessione</h2>
      <label>Nome <input data-setting="name" value="${escapeHtml(session.name)}" maxlength="100" /></label>
      <label class="inline"><input type="checkbox" data-setting="hasGlossyHolds" ${session.user.hasGlossyHolds ? 'checked' : ''} /> Sono presenti prese lucide</label>
      <p class="hint">Con le prese lucide l'identificazione unisce le regioni spezzate da buchi senza dati; cambiando l'impostazione le regioni attuali restano: usa "Ricalcola".</p>
      <label>Prese attese <input data-setting="expectedHolds" inputmode="numeric" value="${session.user.expectedHolds ?? ''}" placeholder="—" /></label>
      <p class="hint">Pannello ${formatNumber(session.user.panelLongMm)} × ${formatNumber(session.user.panelShortMm)} mm; cella ${session.parameters.autoCellSize ? 'automatica' : `${formatNumber(session.parameters.cellMm, 2)} mm`}.</p>
      <label>Scala dal lato
        <select data-setting="scaleFrom">
          <option value="long" ${session.parameters.scaleFrom === 'long' ? 'selected' : ''}>lungo</option>
          <option value="short" ${session.parameters.scaleFrom === 'short' ? 'selected' : ''}>corto</option>
        </select>
      </label>
      <p class="hint">${escapeHtml(alternative)} Cambiare lato riesegue l'analisi.</p>`;
  }

  function renderNotices(): void {
    if (!state || !detail) return;
    const notices = [...buildNotices(state.panel, state.regions, detail.warnings), ...autoMergeNotices(state.regions, detail.session.user.hasGlossyHolds)];
    noticesList.innerHTML = notices.map((notice) => `<li data-level="${notice.level}">${escapeHtml(notice.text)}</li>`).join('');
  }

  function renderSelection(): void {
    if (!state || selected.size === 0) {
      selectionBox.textContent = 'Nessuna regione selezionata.';
      return;
    }
    const items = state.regions.regions.filter((region) => selected.has(region.id));
    selectionBox.innerHTML = `<ul class="plain">${items
      .map(
        (region) =>
          `<li><strong>Regione ${region.id}</strong>: ${formatNumber(region.boundsMm[2] - region.boundsMm[0], 1)} × ${formatNumber(region.boundsMm[3] - region.boundsMm[1], 1)} mm, ` +
          `area ${formatNumber(region.areaMm2)} mm², altezza ${formatNumber(region.maxHeightMm, 1)} mm` +
          `${region.noDataFraction > 0.1 ? `, <span class="warning">${formatNumber(region.noDataFraction * 100)}% senza dati</span>` : ''}` +
          `${region.touchesBorder ? ', <span class="warning">tocca il bordo</span>' : ''}` +
          `${region.autoMerge ? `<br /><span class="warning">${escapeHtml(describeAutoMerge(region) ?? '')}</span>` : ''}</li>`,
      )
      .join('')}</ul>`;
  }

  function renderRegionList(): void {
    if (!state) {
      regionList.innerHTML = '<li class="hint">Nessuna analisi.</li>';
      return;
    }
    regionList.innerHTML = state.regions.regions
      .map(
        (region) =>
          `<li><button type="button" class="region-item ${selected.has(region.id) ? 'selected' : ''}" data-region="${region.id}">
            <span class="swatch" style="background: rgb(${region.meanColorSrgb.join(',')})"></span>
            ${region.id} <small>${formatNumber(region.boundsMm[2] - region.boundsMm[0])} × ${formatNumber(region.boundsMm[3] - region.boundsMm[1])} mm</small>
            ${region.touchesBorder ? '<small class="warning">bordo</small>' : ''}
            ${region.autoMerge ? '<small class="warning" title="Unita automaticamente attraverso un buco senza dati">unita, da verificare</small>' : ''}
          </button></li>`,
      )
      .join('');
  }

  function renderToolbar(): void {
    const ready = state !== null && !busy && !(detail?.busy ?? false);
    root.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.tool === tool));
      button.disabled = !ready;
    });
    const action = (name: string) => required<HTMLButtonElement>(root, `[data-action="${name}"]`);
    action('merge').disabled = !ready || selected.size < 2;
    action('delete').disabled = !ready || selected.size === 0;
    const undoDepth = detail?.analysis?.undoDepth ?? 0;
    action('undo').disabled = !ready || undoDepth === 0;
    action('undo').title = detail?.analysis?.undoOperation ? `Annulla: ${detail.analysis.undoOperation} (${undoDepth} disponibili)` : 'Niente da annullare';
    action('recompute').disabled = !ready;
    required<HTMLElement>(root, '[data-recompute-glossy]').hidden = !(detail?.session.user.hasGlossyHolds ?? false);
    const analysisState = detail?.session.stages.analysis?.state;
    action('confirm').disabled = !ready || (state?.regions.regions.length ?? 0) === 0 || !(analysisState === 'completed' || analysisState === 'stale');
    const extractionState = detail?.session.stages.extraction?.state;
    required<HTMLElement>(root, '[data-holds-link]').hidden = !extractionState || extractionState === 'notRun';
    hint.textContent = toolHints[tool];
  }

  function updateDraft(): void {
    view.setDraft(tool === 'select' ? null : { points: draft, closed: tool === 'add' || tool === 'corners', color: toolColors[tool] });
    if (tool === 'select') {
      draftCard.hidden = true;
      return;
    }
    draftCard.hidden = false;
    const count = draft.length;
    switch (tool) {
      case 'split':
        draftCard.innerHTML = `<h2>Dividi</h2><p>${selected.size === 1 ? `Regione ${[...selected][0]}` : '<span class="warning">Seleziona prima una sola regione.</span>'}; punti: ${count}.</p>
          <div class="row"><button type="button" data-draft="apply" ${count >= 2 ? '' : 'disabled'}>Applica divisione</button><button type="button" data-draft="clear">Ricomincia</button></div>`;
        break;
      case 'add': {
        const target = selected.size === 1 ? [...selected][0] : null;
        draftCard.innerHTML = `<h2>Aggiungi</h2><p>Vertici: ${count}.</p>
          ${target !== null ? `<label class="inline"><input type="checkbox" data-extend checked /> Estendi la regione ${target}</label>` : '<p class="hint">Diventa una regione nuova (seleziona una regione per estenderla).</p>'}
          <div class="row"><button type="button" data-draft="apply" ${count >= 3 ? '' : 'disabled'}>Applica</button><button type="button" data-draft="clear">Ricomincia</button></div>`;
        break;
      }
      case 'corners':
        draftCard.innerHTML = `<h2>Angoli del pannello</h2><p>Angoli indicati: ${count} di 4. Si possono indicare anche fuori dall'immagine.</p>
          <p class="hint">Applicando, l'analisi viene rieseguita con il nuovo rettangolo e le modifiche manuali alle regioni vengono sostituite.</p>
          <div class="row"><button type="button" data-draft="apply" ${count === 4 ? '' : 'disabled'}>Applica angoli</button><button type="button" data-draft="clear">Ricomincia</button></div>`;
        break;
      case 'measure': {
        const length = count === 2 ? Math.hypot(draft[0].x - draft[1].x, draft[0].y - draft[1].y) : null;
        draftCard.innerHTML = `<h2>Misura di scala</h2><p>Punti: ${count} di 2.${length !== null ? ` Distanza sulla vista: ${formatNumber(length, 1)} mm.` : ''}</p>
          <label>Distanza reale (mm) <input data-distance inputmode="decimal" /></label>
          <p class="hint">Applicando, l'analisi viene rieseguita con la nuova scala e le modifiche manuali alle regioni vengono sostituite.</p>
          <div class="row"><button type="button" data-draft="apply" ${count === 2 ? '' : 'disabled'}>Applica misura</button><button type="button" data-draft="clear">Ricomincia</button></div>`;
        break;
      }
    }
  }

  function setTool(next: Tool): void {
    tool = next;
    draft = [];
    renderToolbar();
    updateDraft();
  }

  function onViewClick(point: PointMm, event: MouseEvent): void {
    if (!state || busy) return;
    switch (tool) {
      case 'select': {
        const id = regionAt(point);
        const additive = event.shiftKey || event.ctrlKey || event.metaKey;
        if (id === 0) {
          if (!additive) selected = new Set();
        } else if (additive) {
          selected.has(id) ? selected.delete(id) : selected.add(id);
        } else {
          selected = new Set([id]);
        }
        renderAll();
        return;
      }
      case 'corners':
        if (draft.length >= 4) return;
        break;
      case 'measure':
        if (draft.length >= 2) return;
        break;
    }
    draft = [...draft, point];
    updateDraft();
  }

  async function finishDraft(): Promise<void> {
    if (tool === 'split') {
      await runRegionOperation(splitRequest(selected.size === 1 ? [...selected][0] : null, draft));
    } else if (tool === 'add') {
      const extend = draftCard.querySelector<HTMLInputElement>('[data-extend]')?.checked ?? false;
      await runRegionOperation(addRequest(draft, extend && selected.size === 1 ? [...selected][0] : null));
    } else if (tool === 'corners') {
      await runPanelCorrection(cornersRequest(draft));
    } else if (tool === 'measure') {
      const distance = readOptionalNumber(draftCard.querySelector<HTMLInputElement>('[data-distance]')?.value ?? '');
      await runPanelCorrection(scaleMeasureRequest(draft[0] ?? null, draft[1] ?? null, distance ?? Number.NaN));
    }
  }

  async function runRegionOperation(built: Built<RegionOperationBody>): Promise<void> {
    if (!built.ok) {
      showMessage(message, built.error, 'error');
      return;
    }
    busy = true;
    renderToolbar();
    showMessage(message, 'Salvataggio…');
    try {
      const response = await api.regionOperation(sessionId, built.body);
      selected = new Set(response.resultIds.filter((id) => response.regions.regions.some((region) => region.id === id)));
      draft = [];
      // Gli avvisi (regioni rimaste separate, regioni unite automaticamente) restano visibili dopo il ricaricamento.
      showMessage(message, operationMessage(response).text);
      await load();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    } finally {
      busy = false;
      renderToolbar();
    }
  }

  async function runPanelCorrection(built: Built<PanelCorrectionBody>, confirmText?: string): Promise<void> {
    if (!built.ok) {
      showMessage(message, built.error, 'error');
      return;
    }
    if (!window.confirm(confirmText ?? 'L\'analisi verrà rieseguita: le modifiche manuali alle regioni saranno sostituite. Procedere?')) {
      return;
    }
    try {
      await api.correctPanel(sessionId, built.body);
      showMessage(message, 'Analisi avviata con la correzione del pannello.');
      tool = 'select';
      draft = [];
      onJobStarted();
      await load();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  async function undo(): Promise<void> {
    busy = true;
    renderToolbar();
    try {
      const response = await api.undo(sessionId);
      showMessage(message, `Annullato. Stato attuale: ${response.regions.lastOperation}.`);
      await load();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    } finally {
      busy = false;
      renderToolbar();
    }
  }

  async function deleteSelected(): Promise<void> {
    const ids = [...selected];
    for (const id of ids) {
      await runRegionOperation(deleteRequest(id));
    }
  }

  function fillRecomputeForm(): void {
    if (!state) return;
    for (const input of root.querySelectorAll<HTMLInputElement>('[data-recompute]')) {
      const key = input.dataset.recompute as keyof RegionsDocument['parameters'];
      if (document.activeElement !== input) {
        input.value = formatNumber(state.regions.parameters[key], key === 'minAreaMm2' ? 0 : 2).replace(/\./g, '');
      }
    }
  }

  async function recompute(): Promise<void> {
    const value = (key: string) => readOptionalNumber(required<HTMLInputElement>(root, `[data-recompute="${key}"]`).value) ?? Number.NaN;
    const built = recomputeRequest({ minHeightMm: value('minHeightMm'), minAreaMm2: value('minAreaMm2'), openingMm: value('openingMm') });
    if (built.ok && !window.confirm('Ricalcolare le regioni? Le modifiche manuali vengono sostituite dalla nuova identificazione (si possono annullare).')) {
      return;
    }
    await runRegionOperation(built);
  }

  async function saveSetting(input: HTMLInputElement | HTMLSelectElement): Promise<void> {
    const key = input.dataset.setting;
    if (!key) return;
    let value: unknown;
    if (key === 'hasGlossyHolds') {
      value = (input as HTMLInputElement).checked;
    } else if (key === 'expectedHolds') {
      const number = readOptionalNumber(input.value);
      if (number !== null && !(Number.isInteger(number) && number >= 1)) {
        showMessage(message, 'Le prese attese devono essere un numero intero positivo.', 'error');
        return;
      }
      value = number;
    } else if (key === 'scaleFrom') {
      await runPanelCorrection(
        { ok: true, body: { scaleFrom: input.value as 'long' | 'short' } },
        'Cambiare il lato della scala riesegue l\'analisi e sostituisce le modifiche manuali alle regioni. Procedere?',
      );
      renderSettings();
      return;
    } else {
      value = input.value.trim();
    }
    try {
      detail = await api.patchSession(sessionId, { [key]: value });
      title.textContent = detail.session.name;
      showMessage(message, 'Impostazione salvata.');
      await load();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
      renderSettings();
    }
  }

  // Eventi dei controlli.
  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const toolButton = target.closest<HTMLButtonElement>('[data-tool]');
    if (toolButton) {
      setTool(toolButton.dataset.tool as Tool);
      return;
    }
    const regionButton = target.closest<HTMLButtonElement>('[data-region]');
    if (regionButton && state) {
      const id = Number(regionButton.dataset.region);
      if (event.shiftKey || event.ctrlKey) {
        selected.has(id) ? selected.delete(id) : selected.add(id);
      } else {
        selected = new Set([id]);
        const region = state.regions.regions.find((item) => item.id === id);
        if (region) view.centerOn(region.boundsMm);
      }
      renderAll();
      return;
    }
    const draftButton = target.closest<HTMLButtonElement>('[data-draft]');
    if (draftButton) {
      if (draftButton.dataset.draft === 'clear') {
        draft = [];
        updateDraft();
      } else {
        void finishDraft();
      }
      return;
    }
    const actionButton = target.closest<HTMLButtonElement>('[data-action]');
    switch (actionButton?.dataset.action) {
      case 'merge':
        void runRegionOperation(mergeRequest(selected));
        break;
      case 'delete':
        void deleteSelected();
        break;
      case 'undo':
        void undo();
        break;
      case 'fit':
        view.fit();
        break;
      case 'recompute':
        void recompute();
        break;
      case 'analyze':
        void startAnalysis();
        break;
      case 'confirm':
        void confirmAndSplit();
        break;
      case 'reset-corners':
        void runPanelCorrection({ ok: true, body: { resetCorners: true } });
        break;
      case 'reset-scale':
        void runPanelCorrection({ ok: true, body: { resetScale: true } });
        break;
    }
  });

  root.addEventListener('change', (event) => {
    const target = event.target as HTMLElement;
    if (target instanceof HTMLInputElement && target.dataset.layer) {
      layers[target.dataset.layer as keyof Layers] = target.checked;
      view.setLayers({ ...layers });
      return;
    }
    if ((target instanceof HTMLInputElement || target instanceof HTMLSelectElement) && target.dataset.setting) {
      void saveSetting(target);
    }
  });

  async function confirmAndSplit(): Promise<void> {
    if (!state || state.regions.regions.length === 0) {
      showMessage(message, 'Non ci sono regioni da dividere.', 'error');
      return;
    }
    try {
      await api.extract(sessionId);
      onJobStarted();
      window.location.hash = routeHash({ screen: 'holds', sessionId, holdId: null });
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  async function startAnalysis(): Promise<void> {
    const hasEdits = (detail?.analysis?.undoDepth ?? 0) > 0;
    if (hasEdits && !window.confirm('Rieseguire l\'analisi? Le modifiche manuali alle regioni verranno sostituite.')) {
      return;
    }
    try {
      await api.analyze(sessionId);
      showMessage(message, 'Analisi avviata.');
      onJobStarted();
      await load();
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  const onKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest('input, select, textarea')) return;
    if (event.key === 'Escape') {
      draft = [];
      updateDraft();
    } else if (event.key === 'Enter' && tool !== 'select') {
      void finishDraft();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if ((detail?.analysis?.undoDepth ?? 0) > 0 && !busy) void undo();
    } else if (event.key === 'Delete' && selected.size > 0 && !busy) {
      void deleteSelected();
    } else if (event.key === 'Backspace' && draft.length > 0) {
      draft = draft.slice(0, -1);
      updateDraft();
    }
  };
  window.addEventListener('keydown', onKey);

  const onJobFinished = (event: Event) => {
    const job = (event as CustomEvent<JobInfo>).detail;
    if (job?.sessionId === sessionId) {
      if (job.state === 'failed') showMessage(message, `Analisi non riuscita: ${job.error ?? ''}`, 'error');
      void load();
    }
  };
  window.addEventListener(JOB_FINISHED_EVENT, onJobFinished);

  void load();
  return () => {
    disposed = true;
    window.removeEventListener('keydown', onKey);
    window.removeEventListener(JOB_FINISHED_EVENT, onJobFinished);
    view.dispose();
  };
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}
