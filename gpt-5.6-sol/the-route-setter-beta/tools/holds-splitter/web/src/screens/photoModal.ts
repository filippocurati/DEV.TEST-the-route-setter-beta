/**
 * Modale "Riporta dalla foto": come un copia-incolla dalla foto alla presa. Si sceglie una foto, si vede la presa
 * ritagliata e ingrandita (zoom e spostamento), si traccia il contorno (vertici modificabili, annulla), si sceglie cosa
 * riportare (zona lucida/grip, colore con l'ambito, forma piana/curva) e l'anteprima 3D mostra dove cade, senza
 * indicare la destinazione. Elenco dei riporti con stato, "Mostra", "Elimina" e "Riapplica" dopo una rigenerazione.
 * La scheda "Foto del pannello" gestisce le foto (caricamento, allineamento automatico e a mano).
 */
import { api } from '../api/client';
import type {
  HoldPhotoInfo,
  HoldPhotoProjection,
  HoldSummary,
  PhotoColorScope,
  PhotoShapeKind,
  PhotoTransferItem,
  PhotoTransferKind,
  PhotoTransferList,
  PhotosResponse,
} from '../api/types';
import { errorText, escapeHtml } from '../dom';
import { formatNumber } from '../format';
import { finalAppearance } from '../holds/previews';
import { applyColorMode, showTriangleTints, zoneData, type HoldViewer, type LoadedHold, type ZoneAppearance } from '../holds/viewer';
import { ContourEditor, continuousToPhotoPx, holdRectToContinuous, nearestEdge, nearestVertex, photoPxToContinuous, pointInPolygon, type Vec2 } from '../photos/geometry';
import { ImageCanvas } from '../photos/imageCanvas';
import { trianglesUnderContour } from '../photos/projection';
import {
  DEFAULT_EDGE_MARGIN_MM,
  MAX_EDGE_MARGIN_MM,
  buildTransferRequest,
  colorScopes,
  describeHoldPhoto,
  describeTransfer,
  describeTransferState,
  hexColor,
  medianColor,
  parseHexColor,
  transferAlerts,
  transferDetails,
  transferKinds,
  transferStateLevel,
  transferWarnings,
  type TransferChoice,
} from '../photos/transfers';
import { parseDecimal } from '../holds/review';
import { Modal, typingInField } from '../ui/modal';
import { openModalViewer, renderPendingStatus, sectionHead, type HoldModalContext } from './holdModals';
import { createPhotoPanelTab, type PhotoPanelTab } from './photoPanelTab';

type Tab = 'transfer' | 'photos';
type View3d = 'contour' | 'final';

/** Distanza (pixel dello schermo) entro cui un clic prende un vertice o un lato del contorno. */
const PICK_PX = 9;

/** sRGB 0–255 → lineare 0–1. */
export function srgbToLinear(srgb: readonly number[]): number[] {
  return srgb.slice(0, 3).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
}

/** Tinte dell'anteprima: zona lucida, zona grip, forma (il colore usa il colore stesso). */
const TINT_GLOSSY = [0.2, 0.85, 1.0];
const TINT_GRIP = [0.35, 0.18, 0.05];
const TINT_SHAPE = [0.1, 0.3, 0.85];

/** Apre il modale "Riporta dalla foto". */
export function openPhotoModal(ctx: HoldModalContext, initialTab?: Tab): Modal {
  let hold: HoldSummary = ctx.hold;
  let tab: Tab = initialTab ?? 'transfer';
  let holdPhotos: HoldPhotoInfo[] = [];
  let transfers: PhotoTransferList | null = null;
  let photoId: string | null = null;
  let projection: HoldPhotoProjection | null = null;
  let image: HTMLImageElement | null = null;
  let imageLoading = false;
  let viewer: HoldViewer | null = null;
  let model: LoadedHold | null = null;
  let view3d: View3d = 'contour';
  let appearance: ZoneAppearance | null = null;
  let sampled: number[] | null = null;
  let shown: PhotoTransferItem | null = null;
  let previewFrame = 0;
  let previewInfo = '';
  let dragVertex = -1;
  let dragMoved = false;
  let sending = false;
  const contour = new ContourEditor();
  const choice: TransferChoice = { kind: 'colore', zone: 'lucido', scope: 'selezione', color: null, shape: 'piana', edgeMarginMm: DEFAULT_EDGE_MARGIN_MM };
  let colorSource: 'foto' | 'utente' = 'foto';
  let userColor = '#c08040';
  let photosTab: PhotoPanelTab | null = null;

  const modal = new Modal({
    title: `Riporta dalla foto — ${hold.name}`,
    className: 'modal-photo',
    unsaved: () => {
      const parts: string[] = [];
      if (contour.points.length > 0) parts.push('contorno tracciato non ancora riportato');
      const manual = photosTab?.unsaved();
      if (manual) parts.push(manual);
      return parts.length ? `${parts.join('; ')}.` : null;
    },
  });
  renderPendingStatus(modal, hold);

  modal.stage.innerHTML = `
    <div class="modal-tabs" role="tablist">
      <button type="button" role="tab" data-tab="transfer">Riporta sulla presa</button>
      <button type="button" role="tab" data-tab="photos">Foto del pannello</button>
    </div>
    <div class="tab-body photo-transfer" data-tab-body="transfer">
      <div class="photo-pane">
        <div class="modal-toolbar">
          <label>Foto <select data-field="photo"></select></label>
          <button type="button" data-act="fit-photo">Inquadra la presa</button>
          <button type="button" data-act="undo-contour">Annulla (Ctrl+Z)</button>
          <button type="button" data-act="clear-contour">Ricomincia il contorno</button>
        </div>
        <div class="image-box" data-photo-box><p class="hint empty" data-photo-empty></p></div>
        <p class="hint" data-photo-hint></p>
      </div>
      <div class="model-pane">
        <div class="modal-toolbar">
          <label class="inline"><input type="radio" name="photo-view" value="contour" checked /> Dove cade il contorno</label>
          <label class="inline"><input type="radio" name="photo-view" value="final" /> Colore finale</label>
          <button type="button" data-act="fit-3d">Adatta</button>
        </div>
        <div class="modal-viewer hold-viewer" data-viewer></div>
        <p class="hint" data-preview-info></p>
      </div>
    </div>
    <div class="tab-body" data-tab-body="photos" hidden></div>`;
  modal.side.innerHTML = `<div data-side="transfer"></div><div data-side="photos" hidden></div>`;
  const photoBox = modal.stage.querySelector<HTMLElement>('[data-photo-box]')!;
  const photoHint = modal.stage.querySelector<HTMLElement>('[data-photo-hint]')!;
  const photoEmpty = modal.stage.querySelector<HTMLElement>('[data-photo-empty]')!;
  const viewerBox = modal.stage.querySelector<HTMLElement>('[data-viewer]')!;
  const sideTransfer = modal.side.querySelector<HTMLElement>('[data-side="transfer"]')!;
  const sidePhotos = modal.side.querySelector<HTMLElement>('[data-side="photos"]')!;
  const stagePhotos = modal.stage.querySelector<HTMLElement>('[data-tab-body="photos"]')!;

  // ------------------------------------------------------------------ tela della foto e contorno

  const canvas = new ImageCanvas(photoBox, {
    onPress: (point) => {
      if (!image) return false;
      const px = continuousToPhotoPx(point);
      const index = nearestVertex(contour.points, px, PICK_PX / canvas.zoom);
      if (index < 0) return false;
      dragVertex = index;
      dragMoved = false;
      return true;
    },
    onDrag: (point) => {
      if (dragVertex < 0) return;
      if (!dragMoved) contour.beginMove();
      dragMoved = true;
      contour.move(dragVertex, clampToPhoto(continuousToPhotoPx(point)));
      canvas.requestDraw();
    },
    onRelease: () => {
      const index = dragVertex;
      dragVertex = -1;
      if (dragMoved) {
        contour.endMove();
        contourChanged();
        return;
      }
      // Clic su un vertice senza spostarlo: sul primo vertice chiude il contorno.
      if (index === 0 && !contour.closed && contour.points.length >= 3) {
        contour.close();
        contourChanged();
      }
    },
    onClick: (point) => {
      if (!image) return;
      const px = clampToPhoto(continuousToPhotoPx(point));
      if (contour.closed) {
        const edge = nearestEdge(contour.points, px, PICK_PX / canvas.zoom, true);
        if (edge >= 0) {
          contour.insertAfter(edge, px);
          contourChanged();
        } else {
          photoHint.textContent = 'Contorno chiuso: trascina i vertici, clic su un lato per aggiungerne uno, tasto destro su un vertice per toglierlo. "Ricomincia" per un contorno nuovo.';
        }
        return;
      }
      contour.add(px);
      contourChanged();
    },
    onDoubleClick: () => {
      if (contour.close()) contourChanged();
    },
    onContextClick: (point) => {
      const index = nearestVertex(contour.points, continuousToPhotoPx(point), PICK_PX / canvas.zoom);
      if (index >= 0) {
        contour.remove(index);
        contourChanged();
      }
    },
    draw: (context, toScreen) => drawContour(context, toScreen),
  });
  modal.onDispose(() => canvas.dispose());

  function clampToPhoto(point: Vec2): Vec2 {
    if (!projection) return point;
    return [Math.min(projection.width - 0.5, Math.max(-0.5, point[0])), Math.min(projection.height - 0.5, Math.max(-0.5, point[1]))];
  }

  function drawPolygon(context: CanvasRenderingContext2D, toScreen: (p: readonly number[]) => Vec2, points: readonly (readonly number[])[], closed: boolean): void {
    if (points.length === 0) return;
    context.beginPath();
    points.forEach((p, k) => {
      const s = toScreen(photoPxToContinuous(p));
      if (k === 0) context.moveTo(s[0], s[1]);
      else context.lineTo(s[0], s[1]);
    });
    if (closed) context.closePath();
  }

  function drawContour(context: CanvasRenderingContext2D, toScreen: (p: readonly number[]) => Vec2): void {
    // Rettangolo della presa (dove guardare).
    if (projection) {
      const r = holdRectToContinuous(projection.holdRectPx);
      const a = toScreen([r[0], r[1]]);
      const b = toScreen([r[2], r[3]]);
      context.setLineDash([6, 6]);
      context.strokeStyle = 'rgba(255,255,255,0.55)';
      context.lineWidth = 1;
      context.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      context.setLineDash([]);
    }
    // Riporto mostrato dall'elenco.
    if (shown && shown.photoId === photoId) {
      drawPolygon(context, toScreen, shown.contourPx, true);
      context.strokeStyle = 'rgba(255, 220, 0, 0.9)';
      context.lineWidth = 2;
      context.setLineDash([4, 3]);
      context.stroke();
      context.setLineDash([]);
    }
    const points = contour.points;
    if (points.length === 0) return;
    drawPolygon(context, toScreen, points, contour.closed);
    if (contour.closed) {
      context.fillStyle = 'rgba(0, 200, 255, 0.18)';
      context.fill();
    }
    context.strokeStyle = contour.problem() && contour.closed ? '#ff4040' : '#00d0ff';
    context.lineWidth = 2;
    context.stroke();
    points.forEach((p, k) => {
      const s = toScreen(photoPxToContinuous(p));
      context.beginPath();
      context.rect(s[0] - (k === 0 ? 6 : 4), s[1] - (k === 0 ? 6 : 4), k === 0 ? 12 : 8, k === 0 ? 12 : 8);
      context.fillStyle = k === 0 && !contour.closed ? '#ffcc00' : '#ffffff';
      context.fill();
      context.strokeStyle = '#003040';
      context.lineWidth = 1.5;
      context.stroke();
    });
  }

  function contourChanged(): void {
    canvas.requestDraw();
    shown = null;
    sampled = null;
    const problem = contour.problem();
    photoHint.textContent = contour.points.length === 0
      ? 'Clic per mettere i vertici del contorno attorno alla parte da riportare; chiudi con un clic sul primo vertice (giallo) o con un doppio clic. Rotella: zoom; trascina un punto libero: sposta.'
      : problem ?? 'Contorno chiuso: trascina i vertici per correggerlo, clic su un lato per aggiungerne uno, tasto destro su un vertice per toglierlo.';
    if (!problem && choice.kind === 'colore') sampleColor();
    schedulePreview();
    renderTransferSide();
  }

  /** Stima del colore dalla foto: mediana dei pixel dentro il contorno (il server usa solo i pixel ben illuminati della presa). */
  function sampleColor(): void {
    if (!image || contour.problem()) return;
    const points = contour.points;
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys)));
    const x1 = Math.min(image.naturalWidth, Math.ceil(Math.max(...xs)) + 1);
    const y1 = Math.min(image.naturalHeight, Math.ceil(Math.max(...ys)) + 1);
    const width = x1 - x0;
    const height = y1 - y0;
    if (width <= 0 || height <= 0) return;
    const scratch = document.createElement('canvas');
    scratch.width = width;
    scratch.height = height;
    const context = scratch.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    context.drawImage(image, x0, y0, width, height, 0, 0, width, height);
    const data = context.getImageData(0, 0, width, height).data;
    const step = Math.max(1, Math.floor((width * height) / 60000));
    sampled = medianColor(data, (pixel) => pointInPolygon(x0 + (pixel % width), y0 + Math.floor(pixel / width), points), step);
  }

  // ------------------------------------------------------------------ anteprima 3D

  function schedulePreview(): void {
    if (previewFrame) return;
    previewFrame = requestAnimationFrame(() => {
      previewFrame = 0;
      refresh3d();
    });
  }
  modal.onDispose(() => cancelAnimationFrame(previewFrame));

  function currentTint(): number[] {
    if (choice.kind === 'zona') return choice.zone === 'lucido' ? TINT_GLOSSY : TINT_GRIP;
    if (choice.kind === 'forma') return TINT_SHAPE;
    const srgb = colorSource === 'utente' ? parseHexColor(userColor) : sampled;
    return srgb ? srgbToLinear(srgb) : [1, 0.3, 0.8];
  }

  function itemTint(item: PhotoTransferItem): number[] {
    if (item.kind === 'zona') return item.zone === 'lucido' ? TINT_GLOSSY : TINT_GRIP;
    if (item.kind === 'forma') return TINT_SHAPE;
    return item.colorSrgb ? srgbToLinear(item.colorSrgb) : [1, 0.3, 0.8];
  }

  function refresh3d(): void {
    if (!model || !viewer) return;
    const info = modal.stage.querySelector<HTMLElement>('[data-preview-info]')!;
    if (view3d === 'final') {
      applyColorMode(model, 'final', hold.finalColorLinear, appearance);
      info.textContent = 'Colore finale come nell\'anteprima e nell\'export (con le zone e i colori dalla foto già riportati).';
      viewer.requestRender();
      return;
    }
    applyColorMode(model, 'scan', hold.finalColorLinear, null);
    const state = zoneData(model);
    if (shown?.result && state) {
      const flags = new Uint8Array(state.data.triangleCount);
      for (const t of shown.result.triangles) if (t < flags.length) flags[t] = 1;
      showTriangleTints(model, flags, [itemTint(shown)], 0.85);
      info.textContent = `${describeTransfer(shown)}: ${formatNumber(shown.result.triangleCount)} triangoli scelti dal server.`;
    } else if (state && projection && contour.points.length >= 3 && !contour.problem()) {
      const started = performance.now();
      const selection = trianglesUnderContour(state.positions, state.index, projection, contour.points);
      showTriangleTints(model, selection.selected, [currentTint()], choice.kind === 'colore' ? 0.9 : 0.75);
      previewInfo =
        `Anteprima: ${formatNumber(selection.count)} triangoli sotto il contorno` +
        (selection.hidden || selection.grazing ? ` (esclusi ${formatNumber(selection.hidden)} nascosti, ${formatNumber(selection.grazing)} visti di taglio)` : '') +
        ` · ${formatNumber(performance.now() - started, 0)} ms. La scelta esatta la fa il server con "Riporta".`;
      info.textContent = selection.count === 0 ? 'Il contorno non copre parti visibili della presa in questa foto.' : previewInfo;
    } else {
      info.textContent = 'Traccia e chiudi un contorno sulla foto: qui compare dove cade sulla presa.';
    }
    viewer.requestRender();
  }

  // ------------------------------------------------------------------ foto

  async function selectPhoto(id: string | null): Promise<void> {
    photoId = id;
    projection = null;
    image = null;
    canvas.setImage(null, 1, 1);
    if (contour.points.length > 0) contour.clear();
    shown = null;
    if (!id) {
      renderPhotoState();
      schedulePreview();
      return;
    }
    imageLoading = true;
    renderPhotoState();
    try {
      const [loadedProjection, loadedImage] = await Promise.all([
        api.holdProjection(ctx.sessionId, hold.id, id),
        new Promise<HTMLImageElement>((resolve, reject) => {
          const element = new Image();
          element.onload = () => resolve(element);
          element.onerror = () => reject(new Error('Foto non disponibile.'));
          element.src = api.photoImageUrl(ctx.sessionId, id, 'full');
        }),
      ]);
      if (modal.isClosed || photoId !== id) return;
      projection = loadedProjection;
      image = loadedImage;
      canvas.setImage(image, image.naturalWidth, image.naturalHeight);
      canvas.fitRect(holdRectToContinuous(projection.holdRectPx));
    } catch (error) {
      modal.setMessage(`Foto ${id}: ${errorText(error)}`, 'error');
    } finally {
      imageLoading = false;
      renderPhotoState();
      contourChanged();
    }
  }

  function renderPhotoState(): void {
    const select = modal.stage.querySelector<HTMLSelectElement>('[data-field="photo"]')!;
    select.innerHTML = holdPhotos.length
      ? holdPhotos
          .map((photo) => `<option value="${escapeHtml(photo.photoId)}" ${photo.photoId === photoId ? 'selected' : ''} ${photo.visible ? '' : 'disabled'}>${escapeHtml(photo.photoId)} · ${escapeHtml(photo.originalName)} — ${escapeHtml(describeHoldPhoto(photo))}</option>`)
          .join('')
      : '<option value="">nessuna foto allineata</option>';
    select.disabled = holdPhotos.length === 0;
    photoEmpty.hidden = !!image;
    photoEmpty.innerHTML = imageLoading
      ? 'Caricamento della foto…'
      : holdPhotos.length === 0
        ? 'Nessuna foto allineata mostra questa presa. Carica e allinea le foto nella scheda&nbsp;<button type="button" class="link" data-tab="photos">Foto del pannello</button>.'
        : 'Scegli una foto.';
  }

  async function loadHoldPhotos(): Promise<void> {
    try {
      const response = await api.holdPhotos(ctx.sessionId, hold.id);
      holdPhotos = response.photos;
    } catch (error) {
      holdPhotos = [];
      modal.setMessage(`Foto della presa non disponibili: ${errorText(error)}`, 'error');
    }
    const keep = photoId && holdPhotos.some((photo) => photo.photoId === photoId && photo.visible) ? photoId : null;
    const first = keep ?? holdPhotos.find((photo) => photo.visible)?.photoId ?? null;
    if (first !== photoId || !image) await selectPhoto(first);
    else renderPhotoState();
  }

  // ------------------------------------------------------------------ comandi dei riporti

  function renderTransferSide(): void {
    const kinds = transferKinds(ctx.glossyEnabled, ctx.zonesDirty);
    const zonesUsed = !!hold.zones?.used;
    const scopes = colorScopes(zonesUsed);
    const current = kinds.find((item) => item.kind === choice.kind)!;
    const built = buildTransferRequest(photoId, contour.points, contour.closed, choice);
    const colorPreview = colorSource === 'utente' ? userColor : sampled ? hexColor(sampled) : null;
    const list = transfers;
    const alerts = list ? transferAlerts(list) : [];
    sideTransfer.innerHTML = `
      <section class="modal-section">
        ${sectionHead('Cosa riportare', current.effect, current.effect === 'immediate' ? 'si applica subito' : 'richiede «Rigenera la presa»')}
        <div class="choice-list" role="radiogroup" aria-label="Tipo di riporto">
          ${kinds
            .map(
              (item) => `<label class="choice" data-disabled="${!item.available}">
                <input type="radio" name="kind" value="${item.kind}" ${item.kind === choice.kind ? 'checked' : ''} ${item.available ? '' : 'disabled'} />
                <span>${escapeHtml(item.label)} <span class="effect-chip" data-effect="${item.effect}">${item.effect === 'immediate' ? 'subito' : 'con «Rigenera»'}</span>
                ${item.reason ? `<br /><span class="hint">${escapeHtml(item.reason)}</span>` : ''}</span></label>`,
            )
            .join('')}
        </div>
        ${choice.kind === 'zona' ? `
          <div class="row" role="radiogroup" aria-label="Zona">
            <label class="inline"><input type="radio" name="zone" value="lucido" ${choice.zone === 'lucido' ? 'checked' : ''} /> lucido</label>
            <label class="inline"><input type="radio" name="zone" value="grip" ${choice.zone === 'grip' ? 'checked' : ''} /> grip</label>
          </div>` : ''}
        ${choice.kind === 'colore' ? `
          <label>Dove
            <select data-field="scope">
              ${scopes.map((scope) => `<option value="${scope.value}" ${scope.value === choice.scope ? 'selected' : ''} ${scope.available ? '' : 'disabled'}>${escapeHtml(scope.label)}${scope.reason ? ` — ${escapeHtml(scope.reason)}` : ''}</option>`).join('')}
            </select></label>
          <div class="row" role="radiogroup" aria-label="Colore">
            <label class="inline"><input type="radio" name="color-source" value="foto" ${colorSource === 'foto' ? 'checked' : ''} /> dalla foto</label>
            <label class="inline"><input type="radio" name="color-source" value="utente" ${colorSource === 'utente' ? 'checked' : ''} /> indicato:</label>
            <input type="color" data-field="color" value="${escapeHtml(userColor)}" ${colorSource === 'utente' ? '' : 'disabled'} aria-label="Colore indicato" />
          </div>
          <p class="hint">${colorPreview ? `<span class="swatch big" style="background:${escapeHtml(colorPreview)}"></span> ${escapeHtml(colorPreview)}${colorSource === 'foto' ? ' (stima nel browser: il server campiona solo i pixel ben illuminati della presa)' : ''}` : 'Il colore compare quando il contorno è chiuso.'}</p>
          ${choice.scope !== 'selezione' ? '<p class="hint">Con l\'ambito di zona il contorno serve solo a campionare il colore: si colora tutta la zona.</p>' : ''}` : ''}
        ${choice.kind === 'forma' ? `
          <div class="row" role="radiogroup" aria-label="Forma">
            <label class="inline"><input type="radio" name="shape" value="piana" ${choice.shape === 'piana' ? 'checked' : ''} /> faccia piana</label>
            <label class="inline"><input type="radio" name="shape" value="curva" ${choice.shape === 'curva' ? 'checked' : ''} /> curva</label>
          </div>
          <label>Margine dallo spigolo (mm, 0–${MAX_EDGE_MARGIN_MM}) <input data-field="margin" inputmode="decimal" size="4" value="${formatNumber(choice.edgeMarginMm, 1)}" /></label>` : ''}
        <ul class="warnings">${transferWarnings(choice).map((text) => `<li>${escapeHtml(text)}</li>`).join('')}</ul>
        <div class="row end">
          <button type="button" class="primary" data-act="send" ${built.ok && !sending ? '' : 'disabled'} title="${escapeHtml(built.ok ? '' : built.error)}">Riporta sulla presa</button>
        </div>
        ${built.ok ? '' : `<p class="hint">${escapeHtml(built.error)}</p>`}
      </section>
      <section class="modal-section">
        <div class="modal-section-head"><h3>Riporti di questa presa</h3>
          <span class="hint">${list ? `${list.items.length}` : '…'}</span></div>
        ${alerts.map((alert) => `<p class="hint ${alert.level === 'error' ? 'error' : 'warning'}">${escapeHtml(alert.text)}</p>`).join('')}
        <ol class="transfer-list">
          ${
            list && list.items.length
              ? list.items
                  .map((item) => {
                    const level = transferStateLevel(item);
                    return `<li data-level="${level}" data-selected="${shown?.id === item.id}">
                      <div><strong>${escapeHtml(describeTransfer(item))}</strong> <span class="status-chip" data-level="${level}">${escapeHtml(describeTransferState(item.state))}</span></div>
                      <div class="hint">foto ${escapeHtml(item.photoId)}${transferDetails(item).length ? ' · ' : ''}${transferDetails(item).map(escapeHtml).join(' · ')}</div>
                      <div class="row">
                        <button type="button" data-show="${escapeHtml(item.id)}">Mostra</button>
                        <button type="button" data-delete="${escapeHtml(item.id)}">Elimina</button>
                      </div></li>`;
                  })
                  .join('')
              : '<li class="hint">Nessun riporto.</li>'
          }
        </ol>
        ${
          list && list.toReapply.length > 0
            ? `<div class="reapply">
                <p class="hint">Dopo «Rigenera la presa» la mesh è cambiata: "Riapplica" riproietta i contorni sulla forma nuova.</p>
                <label class="inline"><input type="checkbox" data-field="update-cameras" /> usa l'allineamento attuale delle foto (se le hai riallineate)</label>
                <label>Zone di partenza <select data-field="zones-base">
                  <option value="auto">automatico</option><option value="grip">tutta grip</option><option value="proposta">proposta automatica</option>
                </select></label>
                <button type="button" class="primary" data-act="reapply">Riapplica (${list.toReapply.length})</button>
              </div>`
            : ''
        }
      </section>`;
  }

  async function send(): Promise<void> {
    const built = buildTransferRequest(photoId, contour.points, contour.closed, choice);
    if (!built.ok || sending) return;
    if (choice.kind === 'colore' && colorSource === 'utente') {
      const color = parseHexColor(userColor);
      if (color) built.body.colorSrgb = color;
    }
    if (ctx.busy()) {
      modal.setMessage('C\'è un lavoro in corso sulla sessione: attendi la fine.', 'error');
      return;
    }
    sending = true;
    renderTransferSide();
    modal.setLoading('Riporto in corso…');
    try {
      const response = await api.addTransfer(ctx.sessionId, hold.id, built.body);
      transfers = response.list;
      contour.clear();
      shown = response.item;
      const kind = response.item.kind;
      const updated = await ctx.changed(kind === 'forma' ? 'pending' : kind === 'zona' ? 'zones' : 'appearance');
      if (updated) hold = updated;
      if (kind !== 'forma') await loadAppearance();
      renderPendingStatus(modal, hold);
      const warnings = response.item.result?.warnings ?? [];
      modal.setMessage(
        kind === 'forma'
          ? `Forma ${response.item.id} aggiunta alle messe a punto: si applica con «Rigenera la presa».`
          : `${response.item.id} riportato: ${formatNumber(response.item.result?.triangleCount ?? 0)} triangoli${response.zonesUpdated ? ', zone aggiornate' : ''}. Anteprima ed export lo usano subito.${warnings.length ? ` ${warnings.join(' ')}` : ''}`,
      );
    } catch (error) {
      modal.setMessage(errorText(error), 'error');
    } finally {
      sending = false;
      modal.setLoading(null);
      contourChanged();
    }
  }

  async function remove(id: string): Promise<void> {
    const item = transfers?.items.find((entry) => entry.id === id);
    if (!item) return;
    const effect = item.kind === 'forma' ? 'La forma esce dalle messe a punto (vale con «Rigenera la presa»).' : item.kind === 'zona' ? 'Le zone vengono ricalcolate senza questo riporto.' : 'Il colore torna quello di prima.';
    if (!window.confirm(`Eliminare ${describeTransfer(item)}?\n${effect}`)) return;
    modal.setLoading('Eliminazione…');
    try {
      const response = await api.deleteTransfer(ctx.sessionId, hold.id, id);
      transfers = response.list;
      if (shown?.id === id) shown = null;
      const updated = await ctx.changed(item.kind === 'forma' ? 'pending' : item.kind === 'zona' ? 'zones' : 'appearance');
      if (updated) hold = updated;
      if (item.kind !== 'forma') await loadAppearance();
      renderPendingStatus(modal, hold);
      modal.setMessage(`${id} eliminato. ${effect}`);
    } catch (error) {
      modal.setMessage(errorText(error), 'error');
    } finally {
      modal.setLoading(null);
      renderTransferSide();
      schedulePreview();
    }
  }

  async function reapply(): Promise<void> {
    if (ctx.busy()) {
      modal.setMessage('C\'è un lavoro in corso sulla sessione: attendi la fine.', 'error');
      return;
    }
    const updateCameras = sideTransfer.querySelector<HTMLInputElement>('[data-field="update-cameras"]')?.checked ?? false;
    const zonesBase = (sideTransfer.querySelector<HTMLSelectElement>('[data-field="zones-base"]')?.value ?? 'auto') as 'auto' | 'grip' | 'proposta';
    modal.setLoading('Riapplicazione dei riporti…');
    try {
      const response = await api.reapplyTransfers(ctx.sessionId, hold.id, { updateCameras, zonesBase });
      transfers = response.list;
      const result = response.result;
      const updated = await ctx.changed('zones');
      if (updated) hold = updated;
      await loadAppearance();
      renderPendingStatus(modal, hold);
      modal.setMessage(
        [
          result.applied.length ? `Riapplicati: ${result.applied.join(', ')}.` : 'Nessun riporto riapplicato.',
          result.failed.length ? `Non riusciti: ${result.failed.join(', ')}.` : '',
          result.zonesUpdated ? 'Zone aggiornate.' : '',
          ...result.warnings,
        ]
          .filter(Boolean)
          .join(' '),
        result.failed.length ? 'error' : 'info',
      );
    } catch (error) {
      modal.setMessage(errorText(error), 'error');
    } finally {
      modal.setLoading(null);
      renderTransferSide();
      schedulePreview();
    }
  }

  async function showItem(id: string): Promise<void> {
    const item = transfers?.items.find((entry) => entry.id === id);
    if (!item) return;
    if (contour.points.length > 0 && !window.confirm('Il contorno tracciato verrà tolto per mostrare il riporto. Continuare?')) return;
    if (item.photoId !== photoId && holdPhotos.some((photo) => photo.photoId === item.photoId)) await selectPhoto(item.photoId);
    if (contour.points.length > 0) contour.clear();
    shown = item;
    view3d = 'contour';
    for (const radio of modal.stage.querySelectorAll<HTMLInputElement>('input[name="photo-view"]')) radio.checked = radio.value === 'contour';
    canvas.requestDraw();
    if (!item.result) modal.setMessage(item.kind === 'forma' ? 'Le forme non hanno triangoli scelti: il contorno è mostrato sulla foto (giallo).' : `${item.id} non ha un risultato valido per la forma attuale: usa "Riapplica".`);
    renderTransferSide();
    refresh3d();
  }

  async function loadTransfers(): Promise<void> {
    try {
      transfers = await api.transfers(ctx.sessionId, hold.id);
    } catch (error) {
      modal.setMessage(`Riporti non disponibili: ${errorText(error)}`, 'error');
    }
    renderTransferSide();
  }

  async function loadAppearance(): Promise<void> {
    try {
      const zones = ctx.glossyEnabled && hold.zones ? await api.zones(ctx.sessionId, hold.id) : null;
      appearance = await finalAppearance(ctx.sessionId, hold, zones);
    } catch {
      appearance = null;
    }
    schedulePreview();
  }

  sideTransfer.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (target.name === 'kind') {
      choice.kind = target.value as PhotoTransferKind;
      if (choice.kind === 'colore' && !sampled) sampleColor();
    } else if (target.name === 'zone') choice.zone = target.value as 'grip' | 'lucido';
    else if (target.name === 'shape') choice.shape = target.value as PhotoShapeKind;
    else if (target.name === 'color-source') {
      colorSource = target.value as 'foto' | 'utente';
      choice.color = colorSource === 'utente' ? parseHexColor(userColor) : null;
    } else if (target.dataset.field === 'scope') choice.scope = target.value as PhotoColorScope;
    else if (target.dataset.field === 'color') {
      userColor = target.value;
      choice.color = parseHexColor(userColor);
    } else if (target.dataset.field === 'margin') {
      const value = parseDecimal(target.value);
      if (value === null || Number.isNaN(value) || value < 0 || value > MAX_EDGE_MARGIN_MM) {
        modal.setMessage(`Margine dallo spigolo: indica un numero tra 0 e ${MAX_EDGE_MARGIN_MM} mm.`, 'error');
        target.value = formatNumber(choice.edgeMarginMm, 1);
        return;
      }
      modal.setMessage('');
      choice.edgeMarginMm = value;
    } else return;
    renderTransferSide();
    schedulePreview();
  });
  sideTransfer.addEventListener('input', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.dataset.field === 'color') {
      userColor = target.value;
      choice.color = parseHexColor(userColor);
      schedulePreview();
    }
  });
  sideTransfer.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const showButton = target.closest<HTMLElement>('[data-show]');
    if (showButton) {
      void showItem(showButton.dataset.show!);
      return;
    }
    const deleteButton = target.closest<HTMLElement>('[data-delete]');
    if (deleteButton) {
      void remove(deleteButton.dataset.delete!);
      return;
    }
    switch (target.closest<HTMLElement>('[data-act]')?.dataset.act) {
      case 'send':
        void send();
        break;
      case 'reapply':
        void reapply();
        break;
    }
  });

  modal.stage.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const tabButton = target.closest<HTMLElement>('[data-tab]');
    if (tabButton) {
      setTab(tabButton.dataset.tab as Tab);
      return;
    }
    switch (target.closest<HTMLElement>('[data-act]')?.dataset.act) {
      case 'fit-photo':
        if (projection) canvas.fitRect(holdRectToContinuous(projection.holdRectPx));
        break;
      case 'undo-contour':
        if (contour.undo()) contourChanged();
        break;
      case 'clear-contour':
        contour.clear();
        contourChanged();
        break;
      case 'fit-3d':
        viewer?.fit();
        break;
    }
  });
  modal.stage.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (target.dataset.field === 'photo') {
      if (contour.points.length > 0 && !window.confirm('Cambiando foto il contorno tracciato si perde. Continuare?')) {
        target.value = photoId ?? '';
        return;
      }
      void selectPhoto(target.value || null);
    }
    if (target.name === 'photo-view') {
      view3d = target.value as View3d;
      schedulePreview();
    }
  });

  modal.onShortcut = (event) => {
    if (typingInField(event)) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (tab === 'photos') photosTab?.undoPoint();
      else if (contour.undo()) contourChanged();
    }
  };

  function setTab(next: Tab): void {
    tab = next;
    for (const button of modal.stage.querySelectorAll<HTMLElement>('.modal-tabs [data-tab]')) button.setAttribute('aria-selected', String(button.dataset.tab === next));
    modal.stage.querySelector<HTMLElement>('[data-tab-body="transfer"]')!.hidden = next !== 'transfer';
    stagePhotos.hidden = next !== 'photos';
    sideTransfer.hidden = next !== 'transfer';
    sidePhotos.hidden = next !== 'photos';
    if (next === 'photos' && !photosTab) {
      photosTab = createPhotoPanelTab(modal, ctx, stagePhotos, sidePhotos, (response) => onPhotosChanged(response));
      void photosTab.reload();
    }
  }

  let lastAligned = '';
  function onPhotosChanged(response: PhotosResponse): void {
    const button = modal.stage.querySelector<HTMLElement>('.modal-tabs [data-tab="photos"]');
    if (button) button.textContent = `Foto del pannello (${response.photos.length})`;
    // Un allineamento nuovo cambia le foto utili per la presa.
    const aligned = response.photos.map((photo) => `${photo.id}:${photo.status}:${photo.alignedAt ?? ''}`).join('|');
    if (lastAligned && aligned !== lastAligned) void loadHoldPhotos();
    lastAligned = aligned;
  }

  // ------------------------------------------------------------------ avvio

  renderTransferSide();
  renderPhotoState();
  setTab(tab);
  void (async () => {
    modal.setLoading('Caricamento delle foto e del modello…');
    try {
      const [opened, photos] = await Promise.all([openModalViewer(viewerBox, ctx.sessionId, hold), api.photos(ctx.sessionId), loadTransfers(), loadAppearance()]);
      if (modal.isClosed) {
        opened.viewer.dispose();
        return;
      }
      viewer = opened.viewer;
      model = opened.model;
      modal.onDispose(() => viewer?.dispose());
      onPhotosChanged(photos);
      await loadHoldPhotos();
      if (holdPhotos.length === 0 && !initialTab) {
        modal.setMessage(photos.photos.length === 0 ? 'La sessione non ha ancora foto del pannello: caricale qui.' : 'Nessuna foto allineata mostra questa presa: allinea le foto (anche a mano) o caricane altre.');
        setTab('photos');
      }
      schedulePreview();
    } catch (error) {
      modal.setMessage(errorText(error), 'error');
    } finally {
      modal.setLoading(null);
    }
  })();

  return modal;
}
