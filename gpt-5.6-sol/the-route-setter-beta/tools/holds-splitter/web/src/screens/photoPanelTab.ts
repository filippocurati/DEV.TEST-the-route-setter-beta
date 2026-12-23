/**
 * Scheda "Foto del pannello" del modale "Riporta dalla foto": caricamento di più foto, elenco con stato ed errore di
 * allineamento, "Allinea" automatico con avanzamento (lavoro photoAlignment), allineamento a mano delle foto non
 * riuscite: coppie di punti corrispondenti cliccati sulla foto e sulla vista dall'alto del pannello (ortofoto
 * dell'analisi, <code>GET …/analysis/orthophoto.png</code> con <code>panel.json</code>: nessun endpoint nuovo).
 */
import { api } from '../api/client';
import type { JobInfo, PanelDocument, PhotoInfo, PhotosResponse } from '../api/types';
import { errorText, escapeHtml } from '../dom';
import { formatBytes, formatNumber } from '../format';
import { JOB_FINISHED_EVENT, JOB_UPDATED_EVENT } from '../jobBar';
import { continuousToPhotoPx, orthoPixelToPanelMm, photoPxToContinuous, type Vec2 } from '../photos/geometry';
import { ImageCanvas } from '../photos/imageCanvas';
import { ManualPairs, describePhotoQuality, describePhotoStatus } from '../photos/transfers';
import type { Modal } from '../ui/modal';
import type { HoldModalContext } from './holdModals';

/** Scheda delle foto del pannello. */
export interface PhotoPanelTab {
  /** Ricarica l'elenco. */
  reload(): Promise<void>;
  /** Coppie dell'allineamento a mano non ancora usate. */
  unsaved(): string | null;
  /** Vero mentre l'allineamento a mano è aperto (Ctrl+Z toglie l'ultimo punto). */
  undoPoint(): boolean;
}

/** Ortofoto del pannello con la sua griglia. */
interface PanelImage {
  image: HTMLImageElement;
  width: number;
  height: number;
  cellMm: number;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Immagine non disponibile (${url}).`));
    image.src = url;
  });
}

/** Da coordinate continue dell'ortofoto ai mm del pannello, e ritorno. */
export function orthoContinuousToPanelMm(point: readonly number[], grid: { height: number; cellMm: number }): Vec2 {
  return orthoPixelToPanelMm(point[0] - 0.5, point[1] - 0.5, grid);
}
export function panelMmToOrthoContinuous(mm: readonly number[], grid: { height: number; cellMm: number }): Vec2 {
  return [mm[0] / grid.cellMm, grid.height - mm[1] / grid.cellMm];
}

/**
 * Crea la scheda dentro <code>stage</code> (area di lavoro) e <code>side</code> (comandi). <code>onPhotosChanged</code>
 * è chiamata quando l'elenco o un allineamento cambiano (la scheda dei riporti ricarica le foto della presa).
 */
export function createPhotoPanelTab(
  modal: Modal,
  ctx: HoldModalContext,
  stage: HTMLElement,
  side: HTMLElement,
  onPhotosChanged: (response: PhotosResponse) => void,
): PhotoPanelTab {
  let response: PhotosResponse | null = null;
  let jobId: string | null = null;
  let jobText = '';
  let manual: { photo: PhotoInfo; pairs: ManualPairs; photoCanvas: ImageCanvas; panelCanvas: ImageCanvas; panel: PanelImage } | null = null;
  /** Coppia evidenziata nell'elenco (-1 nessuna) e lato dell'ultimo punto cliccato (per Ctrl+Z). */
  let selectedPair = -1;
  let lastSides: ('photo' | 'panel')[] = [];
  let panelImage: PanelImage | null = null;
  let uploading = false;

  stage.innerHTML = `
    <div class="photo-grid" data-grid></div>
    <div class="manual-align" data-manual hidden>
      <div class="manual-pane"><h4>Foto <span class="hint" data-manual-photo-name></span></h4><div class="image-box" data-manual-photo></div></div>
      <div class="manual-pane"><h4>Pannello visto dall'alto <span class="hint">(ortofoto dell'analisi)</span></h4><div class="image-box" data-manual-panel></div></div>
    </div>`;
  const grid = stage.querySelector<HTMLElement>('[data-grid]')!;
  const manualBox = stage.querySelector<HTMLElement>('[data-manual]')!;

  function renderSide(): void {
    if (manual) {
      renderManualSide();
      return;
    }
    const photos = response?.photos ?? [];
    const toAlign = photos.filter((photo) => photo.status !== 'allineata').length;
    side.innerHTML = `
      <section class="modal-section">
        <div class="modal-section-head"><h3>Foto del pannello</h3><span class="effect-chip" data-effect="info">valgono per tutte le prese</span></div>
        <p class="hint">Foto del pannello montato, scattate di fronte e in obliquo: servono a riportare zone, colori e forme sulle prese. Vanno allineate al rilievo (analisi del pannello).</p>
        ${response && !response.analysisAvailable ? '<p class="hint warning">Manca l\'analisi del pannello: le foto si possono caricare ma non allineare.</p>' : ''}
        <label class="drop-zone" data-drop>
          <input type="file" accept="image/jpeg,image/png,image/heic,image/*" multiple data-field="upload" ${uploading ? 'disabled' : ''} />
          <span>${uploading ? 'Caricamento…' : 'Scegli le foto o trascinale qui (più foto insieme).'}</span>
        </label>
        <div class="row">
          <button type="button" class="primary" data-act="align" ${toAlign === 0 || jobId || !response?.analysisAvailable ? 'disabled' : ''}>Allinea ${toAlign > 0 ? `(${toAlign})` : ''}</button>
          <button type="button" data-act="realign" ${photos.length === 0 || jobId || !response?.analysisAvailable ? 'disabled' : ''}>Riallinea tutte</button>
        </div>
        <p class="hint" data-job>${escapeHtml(jobText)}</p>
        <p class="hint">"Allinea" cerca da sé i punti in comune tra foto e rilievo. Se una foto non si allinea, usa "Allinea a mano" accanto alla foto.</p>
      </section>`;
  }

  function renderGrid(): void {
    const photos = response?.photos ?? [];
    if (photos.length === 0) {
      grid.innerHTML = '<p class="hint empty">Nessuna foto caricata. Carica le foto del pannello con il riquadro a destra.</p>';
      return;
    }
    grid.innerHTML = photos
      .map(
        (photo) => `<article class="photo-card" data-status="${photo.status}">
          <img src="${escapeHtml(api.photoImageUrl(ctx.sessionId, photo.id, 'preview'))}" alt="" loading="lazy" />
          <div>
            <strong>${escapeHtml(photo.id)} · ${escapeHtml(photo.originalName)}</strong>
            <div class="hint">${photo.width}×${photo.height} px · ${escapeHtml(formatBytes(photo.sizeBytes))}</div>
            <div><span class="status-chip" data-level="${photo.status === 'allineata' ? 'ok' : photo.status === 'fallita' ? 'error' : 'todo'}">${escapeHtml(describePhotoStatus(photo.status))}${photo.method === 'manuale' ? ' (a mano)' : ''}</span></div>
            ${photo.status === 'allineata' ? `<div class="hint">${escapeHtml(describePhotoQuality(photo))}</div>` : ''}
            ${photo.message ? `<div class="hint ${photo.status === 'fallita' ? 'warning' : ''}">${escapeHtml(photo.message)}</div>` : ''}
            <div class="row">
              <button type="button" data-manual-open="${escapeHtml(photo.id)}" ${!response?.analysisAvailable || jobId ? 'disabled' : ''}>Allinea a mano…</button>
              <button type="button" data-delete="${escapeHtml(photo.id)}" ${jobId ? 'disabled' : ''}>Elimina</button>
            </div>
          </div>
        </article>`,
      )
      .join('');
  }

  async function reload(): Promise<void> {
    try {
      response = await api.photos(ctx.sessionId);
      onPhotosChanged(response);
    } catch (error) {
      modal.setMessage(`Foto non disponibili: ${errorText(error)}`, 'error');
    }
    renderSide();
    renderGrid();
  }

  async function upload(files: File[]): Promise<void> {
    if (files.length === 0 || uploading) return;
    uploading = true;
    renderSide();
    try {
      const result = await api.uploadPhotos(ctx.sessionId, files);
      const lines: string[] = [];
      if (result.added.length > 0) lines.push(`Caricate ${result.added.length} foto: premi "Allinea".`);
      for (const item of result.errors) lines.push(`${item.name}: ${item.error}`);
      modal.setMessage(lines.join(' '), result.added.length === 0 ? 'error' : 'info');
    } catch (error) {
      modal.setMessage(errorText(error), 'error');
    } finally {
      uploading = false;
      await reload();
    }
  }

  async function startAlign(realign: boolean): Promise<void> {
    if (ctx.busy()) {
      modal.setMessage('C\'è già un lavoro in corso sulla sessione: attendi la fine.', 'error');
      return;
    }
    try {
      const { job } = await api.alignPhotos(ctx.sessionId, realign ? { realign: true } : {});
      trackJob(job);
    } catch (error) {
      modal.setMessage(errorText(error), 'error');
    }
  }

  function trackJob(job: JobInfo): void {
    jobId = job.id;
    jobText = `${job.description}: avvio…`;
    ctx.jobStarted?.();
    renderSide();
    renderGrid();
  }

  const onJobUpdated = (event: Event) => {
    const job = (event as CustomEvent<JobInfo | null>).detail;
    if (!job || job.id !== jobId) return;
    jobText = `${job.description}: ${formatNumber(job.fraction * 100, 0)}%${job.message ? ` — ${job.message}` : ''}`;
    const element = side.querySelector<HTMLElement>('[data-job]');
    if (element) element.textContent = jobText;
    else renderSide();
  };
  const onJobFinished = (event: Event) => {
    const job = (event as CustomEvent<JobInfo | null>).detail;
    if (!job || job.id !== jobId) return;
    jobId = null;
    jobText = job.state === 'completed' ? `${job.description}: fatto. ${job.message ?? ''}` : `${job.description}: ${job.error ?? job.message ?? job.state}`;
    modal.setMessage(jobText, job.state === 'completed' ? 'info' : 'error');
    void reload();
  };
  window.addEventListener(JOB_UPDATED_EVENT, onJobUpdated);
  window.addEventListener(JOB_FINISHED_EVENT, onJobFinished);
  modal.onDispose(() => {
    window.removeEventListener(JOB_UPDATED_EVENT, onJobUpdated);
    window.removeEventListener(JOB_FINISHED_EVENT, onJobFinished);
    closeManual();
  });

  async function loadPanelImage(): Promise<PanelImage> {
    if (panelImage) return panelImage;
    const detail = await api.getSession(ctx.sessionId);
    const version = detail.session.stages.analysis?.updatedAt ?? '';
    const [panel, image] = await Promise.all([
      api.analysisJson<PanelDocument>(ctx.sessionId, 'panel.json', version),
      loadImage(api.analysisUrl(ctx.sessionId, 'orthophoto.png', version)),
    ]);
    panelImage = { image, width: panel.rasterWidth, height: panel.rasterHeight, cellMm: panel.cellMm };
    return panelImage;
  }

  // ------------------------------------------------------------------ allineamento a mano

  function drawMarker(context: CanvasRenderingContext2D, at: Vec2, label: string, selected: boolean, open: boolean): void {
    context.beginPath();
    context.arc(at[0], at[1], selected ? 9 : 7, 0, Math.PI * 2);
    context.fillStyle = open ? 'rgba(255, 200, 0, 0.9)' : selected ? 'rgba(255, 60, 60, 0.95)' : 'rgba(0, 170, 255, 0.9)';
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = '#fff';
    context.stroke();
    context.font = 'bold 13px system-ui, sans-serif';
    context.lineWidth = 3;
    context.strokeStyle = 'rgba(0,0,0,0.8)';
    context.strokeText(label, at[0] + 10, at[1] - 10);
    context.fillStyle = '#fff';
    context.fillText(label, at[0] + 10, at[1] - 10);
  }

  async function openManual(photoId: string): Promise<void> {
    const photo = response?.photos.find((item) => item.id === photoId);
    if (!photo) return;
    modal.setLoading('Caricamento della foto e del pannello…');
    try {
      const [panel, image] = await Promise.all([loadPanelImage(), loadImage(api.photoImageUrl(ctx.sessionId, photo.id, 'preview'))]);
      const scale = photo.width / Math.max(1, photo.previewWidth);
      grid.hidden = true;
      manualBox.hidden = false;
      stage.querySelector<HTMLElement>('[data-manual-photo-name]')!.textContent = `${photo.id} · ${photo.originalName}`;
      const pairs = new ManualPairs(photo.manualPoints);
      selectedPair = -1;
      lastSides = [];
      const photoCanvas = new ImageCanvas(stage.querySelector<HTMLElement>('[data-manual-photo]')!, {
        onClick: (point) => {
          pairs.addPhoto(continuousToPhotoPx(point, scale));
          lastSides.push('photo');
          selectedPair = -1;
          refreshManual();
        },
        draw: (context, toScreen) => {
          pairs.pairs.forEach((pair, index) => {
            if (pair.photoPx) drawMarker(context, toScreen(photoPxToContinuous(pair.photoPx, scale)), String(index + 1), index === selectedPair, !pair.panelMm);
          });
        },
      });
      const panelCanvas = new ImageCanvas(stage.querySelector<HTMLElement>('[data-manual-panel]')!, {
        onClick: (point) => {
          const mm = orthoContinuousToPanelMm(point, panel);
          pairs.addPanel([Math.round(mm[0] * 100) / 100, Math.round(mm[1] * 100) / 100]);
          lastSides.push('panel');
          selectedPair = -1;
          refreshManual();
        },
        draw: (context, toScreen) => {
          pairs.pairs.forEach((pair, index) => {
            if (pair.panelMm) drawMarker(context, toScreen(panelMmToOrthoContinuous(pair.panelMm, panel)), String(index + 1), index === selectedPair, !pair.photoPx);
          });
        },
      });
      photoCanvas.setImage(image, image.naturalWidth, image.naturalHeight);
      photoCanvas.fit();
      panelCanvas.setImage(panel.image, panel.width, panel.height);
      panelCanvas.fit();
      manual = { photo, pairs, photoCanvas, panelCanvas, panel };
      renderSide();
    } catch (error) {
      modal.setMessage(errorText(error), 'error');
    } finally {
      modal.setLoading(null);
    }
  }

  function closeManual(): void {
    if (!manual) return;
    manual.photoCanvas.dispose();
    manual.panelCanvas.dispose();
    manual = null;
    stage.querySelector<HTMLElement>('[data-manual-photo]')!.innerHTML = '';
    stage.querySelector<HTMLElement>('[data-manual-panel]')!.innerHTML = '';
    manualBox.hidden = true;
    grid.hidden = false;
  }

  function refreshManual(): void {
    manual?.photoCanvas.requestDraw();
    manual?.panelCanvas.requestDraw();
    renderManualSide();
  }

  function renderManualSide(): void {
    if (!manual || !response) return;
    const { photo, pairs } = manual;
    const min = response.minManualPoints;
    const recommended = response.recommendedManualPoints;
    side.innerHTML = `
      <section class="modal-section">
        <div class="modal-section-head"><h3>Allinea a mano: ${escapeHtml(photo.id)}</h3></div>
        <ol class="hint steps">
          <li>Scegli un punto riconoscibile (angolo di un foro del pannello, spigolo, vite) e cliccalo sulla foto.</li>
          <li>Clicca lo stesso punto sul pannello visto dall'alto (in qualsiasi ordine).</li>
          <li>Ripeti con punti sparsi su tutta la parte del pannello visibile, non allineati.</li>
        </ol>
        <p class="hint">Rotella: zoom; trascina: sposta. Ctrl+Z toglie l'ultimo punto.</p>
        <p class="counter" data-level="${pairs.complete >= recommended ? 'ok' : pairs.complete >= min ? 'todo' : 'error'}">${escapeHtml(pairs.counter(min, recommended))}</p>
        <ol class="pair-list">
          ${pairs.pairs
            .map(
              (pair, index) => `<li data-selected="${index === selectedPair}">
                <button type="button" class="link" data-pair-select="${index}">${index + 1}.</button>
                foto ${pair.photoPx ? `(${formatNumber(pair.photoPx[0], 0)}; ${formatNumber(pair.photoPx[1], 0)}) px` : '<em>manca</em>'} ↔
                pannello ${pair.panelMm ? `(${formatNumber(pair.panelMm[0], 0)}; ${formatNumber(pair.panelMm[1], 0)}) mm` : '<em>manca</em>'}
                <button type="button" class="icon-button" data-pair-remove="${index}" aria-label="Togli la coppia ${index + 1}">×</button></li>`,
            )
            .join('')}
        </ol>
        <div class="row">
          <button type="button" class="primary" data-act="manual-start" ${pairs.complete < min || jobId ? 'disabled' : ''}>Avvia l'allineamento</button>
          <button type="button" data-act="manual-clear" ${pairs.pairs.length === 0 ? 'disabled' : ''}>Togli tutti i punti</button>
          <button type="button" data-act="manual-close">Torna alle foto</button>
        </div>
        <p class="hint" data-job>${escapeHtml(jobText)}</p>
      </section>`;
  }

  async function startManual(): Promise<void> {
    if (!manual || !response) return;
    const built = manual.pairs.body(response.minManualPoints);
    if (!built.ok) {
      modal.setMessage(built.error, 'error');
      return;
    }
    if (ctx.busy()) {
      modal.setMessage('C\'è già un lavoro in corso sulla sessione: attendi la fine.', 'error');
      return;
    }
    try {
      const { job } = await api.alignPhotoManually(ctx.sessionId, manual.photo.id, built.body);
      closeManual();
      trackJob(job);
      modal.setMessage("Allineamento a mano avviato: l'esito compare nell'elenco delle foto.");
    } catch (error) {
      modal.setMessage(errorText(error), 'error');
    }
  }

  // ------------------------------------------------------------------ eventi

  side.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const select = target.closest<HTMLElement>('[data-pair-select]');
    if (select && manual) {
      selectedPair = Number(select.dataset.pairSelect);
      refreshManual();
      return;
    }
    const remove = target.closest<HTMLElement>('[data-pair-remove]');
    if (remove && manual) {
      manual.pairs.remove(Number(remove.dataset.pairRemove));
      selectedPair = -1;
      lastSides = [];
      refreshManual();
      return;
    }
    switch (target.closest<HTMLElement>('[data-act]')?.dataset.act) {
      case 'align':
        void startAlign(false);
        break;
      case 'realign':
        if (window.confirm('Riallineare tutte le foto? Anche quelle allineate a mano vengono ricalcolate in automatico.')) void startAlign(true);
        break;
      case 'manual-start':
        void startManual();
        break;
      case 'manual-clear':
        if (manual) {
          manual.pairs.pairs.splice(0);
          lastSides = [];
          refreshManual();
        }
        break;
      case 'manual-close':
        if (manual && manual.pairs.pairs.length > 0 && !window.confirm('Chiudere l\'allineamento a mano? I punti cliccati andranno persi.')) return;
        closeManual();
        renderSide();
        break;
    }
  });
  side.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.dataset.field === 'upload' && target.files) void upload(Array.from(target.files));
  });
  side.addEventListener('dragover', (event) => {
    if ((event.target as HTMLElement).closest('[data-drop]')) event.preventDefault();
  });
  side.addEventListener('drop', (event) => {
    if (!(event.target as HTMLElement).closest('[data-drop]')) return;
    event.preventDefault();
    void upload(Array.from(event.dataTransfer?.files ?? []).filter((file) => file.type.startsWith('image/') || /\.(jpe?g|png|heic)$/i.test(file.name)));
  });
  grid.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const open = target.closest<HTMLElement>('[data-manual-open]');
    if (open) {
      void openManual(open.dataset.manualOpen!);
      return;
    }
    const remove = target.closest<HTMLElement>('[data-delete]');
    if (remove) {
      const id = remove.dataset.delete!;
      if (!window.confirm(`Eliminare la foto ${id}? I riporti già fatti restano (hanno la loro copia della camera).`)) return;
      void api
        .deletePhoto(ctx.sessionId, id)
        .then(() => reload())
        .catch((error) => modal.setMessage(errorText(error), 'error'));
    }
  });

  renderSide();
  renderGrid();

  return {
    reload,
    unsaved: () => (manual && manual.pairs.pairs.length > 0 ? `Allineamento a mano di ${manual.photo.id} non avviato (${manual.pairs.pairs.length} punti)` : null),
    undoPoint: () => {
      if (!manual) return false;
      const last = manual.pairs.pairs[manual.pairs.pairs.length - 1];
      if (!last) return true;
      // Toglie l'ultimo punto cliccato; se la coppia resta vuota, la coppia.
      const side = lastSides.pop() ?? (last.panelMm ? 'panel' : 'photo');
      if (side === 'panel') last.panelMm = null;
      else last.photoPx = null;
      if (!last.photoPx && !last.panelMm) manual.pairs.pairs.pop();
      refreshManual();
      return true;
    },
  };
}
