import type { PointMm, RegionInfo } from '../api/types';
import {
  centerOn,
  fitView,
  imageToScreen,
  pan,
  panelToImage,
  panelToScreen,
  screenToPanel,
  zoomAt,
  type RasterGrid,
  type ViewTransform,
} from './coords';
import { labelsToRgba } from './overlay';

/** Livelli attivabili della vista dall'alto (§9.1). */
export interface Layers {
  photo: boolean;
  relief: boolean;
  regions: boolean;
}

/** Disegno in corso di uno strumento (spezzata, poligono, angoli, misura), in mm del pannello. */
export interface Draft {
  points: PointMm[];
  closed: boolean;
  color: string;
}

/** Richiami verso la schermata. */
export interface TopViewCallbacks {
  /** Clic (senza trascinamento) in un punto del pannello. */
  onClick(point: PointMm, event: MouseEvent): void;
  /** Doppio clic: chiude il disegno in corso. */
  onDoubleClick(point: PointMm): void;
  /** Movimento del puntatore sopra la vista; <code>null</code> quando esce. */
  onHover(point: PointMm | null): void;
}

/** Distanza in pixel oltre la quale una pressione del mouse diventa trascinamento (spostamento della vista). */
const DRAG_THRESHOLD = 4;

/**
 * Vista dall'alto del pannello su una tela: immagini del server (foto, rilievo), regioni colorate disegnate da una
 * tela fuori schermo grande quanto il raster, zoom con la rotella attorno al cursore, spostamento trascinando.
 * Le regioni si ricalcolano solo quando cambiano etichette o selezione; zoom e spostamento ridisegnano e basta.
 */
export class TopView {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly overlay = document.createElement('canvas');
  private grid: RasterGrid | null = null;
  private view: ViewTransform = { zoom: 1, offsetX: 0, offsetY: 0 };
  private photo: HTMLImageElement | null = null;
  private relief: HTMLImageElement | null = null;
  private layers: Layers = { photo: true, relief: false, regions: true };
  private regions: RegionInfo[] = [];
  private draft: Draft | null = null;
  private hover: PointMm | null = null;
  private frame = 0;
  private press: { x: number; y: number; moved: boolean; button: number } | null = null;
  private readonly resizeObserver: ResizeObserver;

  constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: TopViewCallbacks,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'top-view';
    this.canvas.tabIndex = 0;
    container.append(this.canvas);
    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('Tela 2D non disponibile.');
    }
    this.context = context;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.bindEvents();
    this.resize();
  }

  /** Imposta la griglia del raster; se cambia, adatta la vista. */
  setGrid(grid: RasterGrid): void {
    const changed = !this.grid || this.grid.width !== grid.width || this.grid.height !== grid.height || this.grid.cellMm !== grid.cellMm;
    this.grid = grid;
    if (changed) {
      this.overlay.width = grid.width;
      this.overlay.height = grid.height;
      this.fit();
    }
  }

  /** Immagini di sfondo. */
  setImages(photo: HTMLImageElement | null, relief: HTMLImageElement | null): void {
    this.photo = photo;
    this.relief = relief;
    this.requestDraw();
  }

  /** Livelli visibili. */
  setLayers(layers: Layers): void {
    this.layers = layers;
    this.requestDraw();
  }

  /** Etichette, regioni (per i numeri) e selezione: ricostruisce la tela delle regioni. */
  setLabels(labels: Uint16Array, regions: RegionInfo[], selected: ReadonlySet<number>): void {
    if (!this.grid) {
      return;
    }
    this.regions = regions;
    const pixels = labelsToRgba(this.grid, labels, { selected });
    const overlayContext = this.overlay.getContext('2d');
    overlayContext?.putImageData(new ImageData(pixels, this.grid.width, this.grid.height), 0, 0);
    this.requestDraw();
  }

  /** Disegno in corso dello strumento attivo. */
  setDraft(draft: Draft | null): void {
    this.draft = draft;
    this.requestDraw();
  }

  /** Mostra tutto il pannello. */
  fit(): void {
    if (this.grid) {
      this.view = fitView(this.grid, this.canvas.width, this.canvas.height);
      this.requestDraw();
    }
  }

  /** Centra un rettangolo del pannello (mm). */
  centerOn(boundsMm: number[]): void {
    if (this.grid) {
      this.view = centerOn(this.grid, this.view, boundsMm, this.canvas.width, this.canvas.height);
      this.requestDraw();
    }
  }

  /** Libera le risorse. */
  dispose(): void {
    this.resizeObserver.disconnect();
    cancelAnimationFrame(this.frame);
    this.canvas.remove();
  }

  private resize(): void {
    const width = Math.max(100, Math.floor(this.container.clientWidth));
    const height = Math.max(100, Math.floor(this.container.clientHeight));
    if (width === this.canvas.width && height === this.canvas.height) {
      return;
    }
    const first = this.canvas.width === 300 && this.canvas.height === 150;
    this.canvas.width = width;
    this.canvas.height = height;
    if (first) {
      this.fit();
    } else {
      this.requestDraw();
    }
  }

  private requestDraw(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.draw());
  }

  private draw(): void {
    const ctx = this.context;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1d2329';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const grid = this.grid;
    if (!grid) {
      return;
    }
    const { zoom, offsetX, offsetY } = this.view;
    ctx.setTransform(zoom, 0, 0, zoom, offsetX, offsetY);
    ctx.imageSmoothingEnabled = zoom < 1;
    ctx.fillStyle = '#cdcdd7';
    ctx.fillRect(0, 0, grid.width, grid.height);
    if (this.layers.photo && this.photo) {
      ctx.drawImage(this.photo, 0, 0, grid.width, grid.height);
    }
    if (this.layers.relief && this.relief) {
      ctx.globalAlpha = this.layers.photo ? 0.55 : 1;
      ctx.drawImage(this.relief, 0, 0, grid.width, grid.height);
      ctx.globalAlpha = 1;
    }
    if (this.layers.regions) {
      ctx.drawImage(this.overlay, 0, 0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Bordo del rettangolo del pannello.
    const topLeft = imageToScreen(this.view, { x: 0, y: 0 });
    ctx.strokeStyle = '#f4f4f4';
    ctx.lineWidth = 1;
    ctx.strokeRect(topLeft.x - 0.5, topLeft.y - 0.5, grid.width * zoom + 1, grid.height * zoom + 1);

    if (this.layers.regions) {
      this.drawRegionNumbers();
    }
    this.drawDraft();
  }

  private drawRegionNumbers(): void {
    const grid = this.grid!;
    const ctx = this.context;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const region of this.regions) {
      const [i, j] = region.labelCellIj;
      const screen = imageToScreen(this.view, panelToImage(grid, { x: (i + 0.5) * grid.cellMm, y: (j + 0.5) * grid.cellMm }));
      if (screen.x < -20 || screen.y < -20 || screen.x > this.canvas.width + 20 || screen.y > this.canvas.height + 20) {
        continue;
      }
      const text = String(region.id);
      const width = ctx.measureText(text).width + 8;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(screen.x - width / 2, screen.y - 8, width, 16);
      ctx.strokeStyle = '#111';
      ctx.strokeRect(screen.x - width / 2 + 0.5, screen.y - 7.5, width - 1, 15);
      ctx.fillStyle = '#111';
      ctx.fillText(text, screen.x, screen.y + 0.5);
    }
  }

  private drawDraft(): void {
    const draft = this.draft;
    if (!draft || !this.grid) {
      return;
    }
    const ctx = this.context;
    const points = draft.points.map((point) => panelToScreen(this.grid!, this.view, point));
    const preview = this.hover ? [...points, panelToScreen(this.grid, this.view, this.hover)] : points;
    if (preview.length > 1) {
      ctx.beginPath();
      ctx.moveTo(preview[0].x, preview[0].y);
      for (const point of preview.slice(1)) {
        ctx.lineTo(point.x, point.y);
      }
      if (draft.closed && preview.length > 2) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.fill();
      }
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = draft.color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    for (const point of points) {
      ctx.fillStyle = draft.color;
      ctx.strokeStyle = '#111';
      ctx.beginPath();
      ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private eventPoint(event: MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private panelPoint(event: MouseEvent): PointMm {
    return screenToPanel(this.grid!, this.view, this.eventPoint(event));
  }

  private bindEvents(): void {
    const canvas = this.canvas;
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.view = zoomAt(this.view, this.eventPoint(event), Math.exp(-event.deltaY * 0.0015));
        this.requestDraw();
      },
      { passive: false },
    );
    canvas.addEventListener('mousedown', (event) => {
      canvas.focus();
      this.press = { ...this.eventPoint(event), moved: false, button: event.button };
    });
    window.addEventListener('mousemove', this.onMove);
    window.addEventListener('mouseup', this.onUp);
    canvas.addEventListener('mouseleave', () => {
      this.hover = null;
      this.callbacks.onHover(null);
      this.requestDraw();
    });
    canvas.addEventListener('dblclick', (event) => {
      if (this.grid) {
        this.callbacks.onDoubleClick(this.panelPoint(event));
      }
    });
  }

  private readonly onMove = (event: MouseEvent) => {
    if (!this.canvas.isConnected) {
      window.removeEventListener('mousemove', this.onMove);
      return;
    }
    const point = this.eventPoint(event);
    if (this.press) {
      const dx = point.x - this.press.x;
      const dy = point.y - this.press.y;
      if (this.press.moved || Math.hypot(dx, dy) > DRAG_THRESHOLD) {
        this.press = { ...point, moved: true, button: this.press.button };
        this.view = pan(this.view, dx, dy);
        this.requestDraw();
        return;
      }
    }
    if (this.grid && event.target === this.canvas) {
      this.hover = this.panelPoint(event);
      this.callbacks.onHover(this.hover);
      if (this.draft) {
        this.requestDraw();
      }
    }
  };

  private readonly onUp = (event: MouseEvent) => {
    if (!this.canvas.isConnected) {
      window.removeEventListener('mouseup', this.onUp);
      return;
    }
    const press = this.press;
    this.press = null;
    if (!press || press.moved || press.button !== 0 || !this.grid || event.target !== this.canvas) {
      return;
    }
    // Il secondo clic di un doppio clic è gestito da "dblclick".
    if (event.detail > 1) {
      return;
    }
    this.callbacks.onClick(this.panelPoint(event), event);
  };
}
