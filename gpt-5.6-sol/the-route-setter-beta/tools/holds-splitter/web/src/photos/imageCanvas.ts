import { fitRect, imageToScreen, screenToImage, zoomImageAt, type ImageView, type Vec2 } from './geometry';

/** Richiami della tela: i punti sono in coordinate continue dell'immagine mostrata. */
export interface ImageCanvasCallbacks {
  /** Pressione del tasto sinistro: true se la gestisce il chiamante (es. trascinamento di un vertice). */
  onPress?(point: Vec2, screen: Vec2, event: PointerEvent): boolean;
  /** Movimento durante una pressione gestita dal chiamante. */
  onDrag?(point: Vec2): void;
  /** Fine di una pressione gestita dal chiamante. */
  onRelease?(point: Vec2): void;
  /** Clic senza trascinamento (tasto sinistro). */
  onClick?(point: Vec2, screen: Vec2, event: PointerEvent): void;
  onDoubleClick?(point: Vec2, screen: Vec2): void;
  /** Clic destro (senza trascinamento). */
  onContextClick?(point: Vec2, screen: Vec2): void;
  onHover?(point: Vec2 | null): void;
  /** Disegno sopra l'immagine, in coordinate dello schermo (usa <code>toScreen</code>). */
  draw?(context: CanvasRenderingContext2D, toScreen: (point: readonly number[]) => Vec2): void;
}

const DRAG_THRESHOLD = 4;
const DOUBLE_CLICK_MS = 350;
const DOUBLE_CLICK_PX = 6;

/**
 * Tela 2D con un'immagine (foto), zoom con la rotella attorno al cursore e spostamento trascinando (tasto sinistro su
 * un punto libero, oppure destro o centrale). Le coordinate continue dell'immagine sono quelle dell'immagine mostrata
 * (pixel i = [i, i+1)).
 */
export class ImageCanvas {
  readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private image: CanvasImageSource | null = null;
  private imageSize: Vec2 = [1, 1];
  private view: ImageView = { zoom: 1, offsetX: 0, offsetY: 0 };
  private frame = 0;
  private press: { x: number; y: number; moved: boolean; button: number; handled: boolean } | null = null;
  private readonly resizeObserver: ResizeObserver;
  private pendingFit: number[] | null = null;
  private lastClick: { time: number; x: number; y: number } | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: ImageCanvasCallbacks,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'image-canvas';
    this.canvas.tabIndex = 0;
    container.append(this.canvas);
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Tela 2D non disponibile.');
    this.context = context;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.bind();
    this.resize();
  }

  /** Immagine mostrata e sue dimensioni (coordinate continue). */
  setImage(image: CanvasImageSource | null, width: number, height: number): void {
    this.image = image;
    this.imageSize = [width, height];
    this.requestDraw();
  }

  /** Inquadra un rettangolo [x0, y0, x1, y1] in coordinate continue. */
  fitRect(rect: readonly number[]): void {
    if (this.canvas.width <= 1 || this.canvas.height <= 1) {
      this.pendingFit = [...rect];
      return;
    }
    this.view = fitRect(rect, this.canvas.width, this.canvas.height);
    this.requestDraw();
  }

  /** Inquadra tutta l'immagine. */
  fit(): void {
    this.fitRect([0, 0, this.imageSize[0], this.imageSize[1]]);
  }

  /** Da coordinate continue a schermo (pixel della tela). */
  toScreen(point: readonly number[]): Vec2 {
    return imageToScreen(this.view, point);
  }

  get zoom(): number {
    return this.view.zoom;
  }

  requestDraw(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.canvas.remove();
  }

  private resize(): void {
    const width = Math.max(50, Math.floor(this.container.clientWidth));
    const height = Math.max(50, Math.floor(this.container.clientHeight));
    if (width === this.canvas.width && height === this.canvas.height) return;
    this.canvas.width = width;
    this.canvas.height = height;
    if (this.pendingFit) {
      const rect = this.pendingFit;
      this.pendingFit = null;
      this.fitRect(rect);
    }
    this.requestDraw();
  }

  private draw(): void {
    const ctx = this.context;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1d2329';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.image) {
      const { zoom, offsetX, offsetY } = this.view;
      ctx.setTransform(zoom, 0, 0, zoom, offsetX, offsetY);
      ctx.imageSmoothingEnabled = zoom < 2;
      ctx.drawImage(this.image, 0, 0, this.imageSize[0], this.imageSize[1]);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    this.callbacks.draw?.(ctx, (point) => this.toScreen(point));
  }

  private eventPoint(event: MouseEvent): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  private bind(): void {
    const canvas = this.canvas;
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.view = zoomImageAt(this.view, this.eventPoint(event), Math.exp(-event.deltaY * 0.0015));
        this.requestDraw();
      },
      { passive: false },
    );
    canvas.addEventListener('pointerdown', (event) => {
      canvas.focus();
      const screen = this.eventPoint(event);
      const handled = event.button === 0 && Boolean(this.callbacks.onPress?.(screenToImage(this.view, screen), screen, event));
      this.press = { x: screen[0], y: screen[1], moved: false, button: event.button, handled };
      window.addEventListener('pointermove', this.onMove);
      window.addEventListener('pointerup', this.onUp);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (this.press) return;
      this.callbacks.onHover?.(screenToImage(this.view, this.eventPoint(event)));
    });
    canvas.addEventListener('pointerleave', () => {
      if (!this.press) this.callbacks.onHover?.(null);
    });
  }

  private readonly onMove = (event: PointerEvent) => {
    const press = this.press;
    if (!press) return;
    const screen = this.eventPoint(event);
    if (press.handled) {
      this.callbacks.onDrag?.(screenToImage(this.view, screen));
      return;
    }
    const dx = screen[0] - press.x;
    const dy = screen[1] - press.y;
    if (press.moved || Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      this.press = { ...press, x: screen[0], y: screen[1], moved: true };
      this.view = { ...this.view, offsetX: this.view.offsetX + dx, offsetY: this.view.offsetY + dy };
      this.requestDraw();
    }
  };

  private readonly onUp = (event: PointerEvent) => {
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    const press = this.press;
    this.press = null;
    if (!press) return;
    const screen = this.eventPoint(event);
    const point = screenToImage(this.view, screen);
    if (press.handled) {
      this.callbacks.onRelease?.(point);
      return;
    }
    if (press.moved) return;
    if (press.button === 2) {
      this.callbacks.onContextClick?.(point, screen);
      return;
    }
    if (press.button !== 0) return;
    // Doppio clic: due clic vicini nel tempo e nello spazio (clic rapidi in punti diversi restano clic singoli).
    const now = performance.now();
    const last = this.lastClick;
    if (last && now - last.time < DOUBLE_CLICK_MS && Math.hypot(screen[0] - last.x, screen[1] - last.y) <= DOUBLE_CLICK_PX) {
      this.lastClick = null;
      this.callbacks.onDoubleClick?.(point, screen);
      return;
    }
    this.lastClick = { time: now, x: screen[0], y: screen[1] };
    this.callbacks.onClick?.(point, screen, event);
  };
}
