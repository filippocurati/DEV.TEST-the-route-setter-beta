import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  MathUtils,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { colliderStatusLabel, holdDisplayName, type HoldManifest } from '../api/holdApi';
import { fetchHoldOptions, optionLabel, type HoldOptions } from '../api/holdSetApi';
import type { HoldUsage } from '../api/holdUsageApi';
import { formatMillimeters, measureHold } from '../holds/holdMeasurements';
import { loadHoldModel, normalizeForPreview, type HoldModelResource } from '../holds/holdResources';
import { createMeasurementGuides, type MeasureAxis, type MeasurementGuides } from './measurementGuides';

/** Dati del set a cui appartiene la presa, mostrati nel pannello anagrafico. */
export interface HoldDetailsContext {
  readonly setName?: string | null;
  readonly setColor?: string | null;
  /** Via che usa la presa, null se disponibile; assente se la disponibilita non e nota. */
  readonly usage?: HoldUsage | null;
}

/** Direzione iniziale della camera: vista di tre quarti per leggere le tre quote. */
const VIEW_DIRECTION = new Vector3(0.62, 0.38, 1).normalize();

/** Gestisce il modale dettagli con renderer e risorse creati e distrutti a ogni apertura. */
export class HoldDetailsModal {
  private readonly dialog: HTMLDialogElement;
  private readonly title: HTMLElement;
  private readonly viewport: HTMLElement;
  private readonly labelLayer: HTMLElement | null;
  private readonly measureToggle: HTMLInputElement | null;
  private cleanup: (() => void) | undefined;
  private guides: MeasurementGuides | undefined;
  private requestRender: (() => void) | undefined;
  private generation = 0;

  /** Collega il controller agli elementi del dialog già presenti nella pagina. */
  constructor(dialog: HTMLDialogElement) {
    this.dialog = dialog;
    this.title = dialog.querySelector<HTMLElement>('[data-details-title]')!;
    this.viewport = dialog.querySelector<HTMLElement>('[data-details-viewport]')!;
    this.labelLayer = dialog.querySelector<HTMLElement>('[data-details-labels]') ?? null;
    this.measureToggle = dialog.querySelector<HTMLInputElement>('[data-details-measure-toggle]') ?? null;
    dialog.querySelector<HTMLButtonElement>('[data-close-details]')!
      .addEventListener('click', () => this.close());
    this.measureToggle?.addEventListener('change', () => {
      this.guides?.setVisible(this.measureToggle!.checked);
      this.requestRender?.();
    });
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.close();
    });
    dialog.addEventListener('close', () => {
      // Un close accodato dall'apertura precedente non deve chiudere quella nuova.
      if (!dialog.open) this.close();
    });
  }

  /** Carica una preview isolata con quote e dati anagrafici; solo l'apertura corrente propaga errori. */
  async open(hold: HoldManifest, context: HoldDetailsContext = {}): Promise<void> {
    this.close();
    const generation = this.generation;
    let resource: HoldModelResource | undefined;
    let object: Group | undefined;
    let renderer: WebGLRenderer | undefined;
    let labelRenderer: CSS2DRenderer | undefined;
    let controls: OrbitControls | undefined;
    let observer: ResizeObserver | undefined;
    let guides: MeasurementGuides | undefined;
    let disposed = false;
    /** Libera anche un'anteprima inizializzata solo parzialmente. */
    const cleanup = (): void => {
      if (disposed) return;
      disposed = true;
      this.guides = undefined;
      this.requestRender = undefined;
      // Ogni risorsa viene rilasciata anche se un altro rilascio fallisce.
      for (const release of [
        () => observer?.disconnect(),
        () => controls?.dispose(),
        () => guides?.dispose(),
        () => labelRenderer?.domElement.remove(),
        () => renderer?.dispose(),
        () => renderer?.forceContextLoss(),
        () => renderer?.domElement.remove(),
        () => object && disposeInstanceOnly(object),
        () => resource?.dispose(),
      ]) {
        try { release(); } catch { /* Prosegue il rilascio delle altre risorse. */ }
      }
    };
    this.cleanup = cleanup;
    try {
      this.title.textContent = holdDisplayName(hold);
      this.viewport.textContent = 'Caricamento modello...';
      this.renderRegistry(hold, context, null);
      this.renderAvailability(context.usage);
      this.renderMeasures(null);
      this.dialog.showModal();
      void fetchHoldOptions().then(
        (options) => { if (generation === this.generation) this.renderRegistry(hold, context, options); },
        () => { /* Senza elenchi i codici restano "Non specificato". */ },
      );

      const loaded = await loadHoldModel(hold);
      if (generation !== this.generation || !this.dialog.open) {
        loaded.dispose();
        return;
      }
      resource = loaded;

      this.viewport.textContent = '';
      const scene = new Scene();
      scene.background = new Color(0x121816);
      object = resource.createInstance();
      // Misure reali del GLB: la normalizzazione successiva trasla soltanto il modello.
      const dimensions = measureHold(object);
      const { size } = normalizeForPreview(object);
      scene.add(object);
      addPreviewLights(scene);
      this.renderMeasures(dimensions);

      if (this.labelLayer && typeof document !== 'undefined') {
        guides = createMeasurementGuides(size, dimensions, createMeasureLabel);
        guides.setVisible(this.measureToggle?.checked ?? true);
        scene.add(guides.group);
        this.guides = guides;
      }

      const camera = new PerspectiveCamera(40, 1, 0.001, 100_000);
      const maxDimension = Math.max(size.x, size.y, size.z, 0.01);
      // Distanza con margine per le quote disegnate fuori dal modello.
      const distance = (maxDimension / 2) / Math.tan(MathUtils.degToRad(20)) * 1.65;
      camera.position.copy(VIEW_DIRECTION).multiplyScalar(distance);
      camera.lookAt(new Vector3());
      camera.near = Math.max(maxDimension / 10_000, 0.0005);
      camera.far = maxDimension * 100;
      camera.updateProjectionMatrix();

      renderer = new WebGLRenderer({ antialias: true });
      renderer.outputColorSpace = SRGBColorSpace;
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.domElement.dataset.detailsCanvas = 'true';
      this.viewport.append(renderer.domElement);
      if (guides && this.labelLayer) {
        labelRenderer = new CSS2DRenderer();
        labelRenderer.domElement.className = 'details-labels-layer';
        this.labelLayer.append(labelRenderer.domElement);
      }
      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, 0, 0);

      /** Ignora i callback rimasti in coda dopo la chiusura. */
      const render = (): void => {
        if (disposed) return;
        renderer!.render(scene, camera);
        labelRenderer?.render(scene, camera);
      };
      this.requestRender = render;
      controls.addEventListener('change', render);
      /** Adatta la proiezione alle dimensioni correnti della viewport dettagli. */
      const resize = (): void => {
        if (disposed) return;
        const width = Math.max(this.viewport.clientWidth, 1);
        const height = Math.max(this.viewport.clientHeight, 1);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer!.setSize(width, height, false);
        labelRenderer?.setSize(width, height);
        guides?.setResolution(width, height);
        render();
      };
      observer = new ResizeObserver(resize);
      observer.observe(this.viewport);
      resize();
    } catch (error) {
      cleanup();
      if (generation !== this.generation) return;
      this.close();
      throw error;
    }
  }

  /** Mostra se la presa e disponibile o in quale via e zona e usata. */
  private renderAvailability(usage: HoldUsage | null | undefined): void {
    const value = this.dialog.querySelector<HTMLElement>('[data-details-availability]');
    if (!value) return;
    value.parentElement!.hidden = usage === undefined;
    value.textContent = usage ? `In uso: ${usage.routeName} (${usage.zoneName})` : 'Disponibile';
    value.dataset.holdAvailability = usage ? 'used' : 'available';
  }

  /** Chiude il dialog e libera renderer, controlli e modello. */
  close(): void {
    this.generation += 1;
    const cleanup = this.cleanup;
    this.cleanup = undefined;
    cleanup?.();
    if (this.dialog.open) {
      this.dialog.close();
    }
    this.viewport.textContent = '';
  }

  /** Compila il pannello anagrafico; gli elenchi possono arrivare dopo l'apertura. */
  private renderRegistry(hold: HoldManifest, context: HoldDetailsContext, options: HoldOptions | null): void {
    const set = this.dialog.querySelector<HTMLElement>('[data-details-set]');
    if (set) {
      set.replaceChildren();
      if (context.setColor) set.append(swatch(context.setColor));
      set.append(document.createTextNode(context.setName?.trim() || 'Non indicato'));
    }
    const type = this.dialog.querySelector<HTMLElement>('[data-details-type]');
    if (type) {
      type.textContent = optionLabel(options?.holdTypes, hold.type);
      type.dataset.code = hold.type ?? '';
    }
    const anchoring = this.dialog.querySelector<HTMLElement>('[data-details-anchoring]');
    if (anchoring) {
      anchoring.textContent = optionLabel(options?.anchorings, hold.anchoring);
      anchoring.dataset.code = hold.anchoring ?? '';
    }
    const color = this.dialog.querySelector<HTMLElement>('[data-details-color]');
    if (color) {
      color.replaceChildren();
      if (hold.color) color.append(swatch(hold.color), document.createTextNode(hold.color.toUpperCase()));
      else color.textContent = 'Non rilevato';
    }
    const collider = this.dialog.querySelector<HTMLElement>('[data-details-collider]');
    if (collider) {
      collider.textContent = colliderStatusLabel(hold.colliderStatus);
      collider.dataset.state = hold.colliderStatus.toLowerCase();
    }
  }

  /** Aggiorna il pannello misure (null = calcolo in corso). */
  private renderMeasures(dimensions: { widthMm: number; heightMm: number; depthMm: number } | null): void {
    const entries: Array<[string, number | undefined]> = [
      ['[data-measure-width]', dimensions?.widthMm],
      ['[data-measure-height]', dimensions?.heightMm],
      ['[data-measure-depth]', dimensions?.depthMm],
    ];
    for (const [selector, value] of entries) {
      const element = this.dialog.querySelector<HTMLElement>(selector);
      if (!element) continue;
      element.textContent = value === undefined ? '—' : formatMillimeters(value);
      element.dataset.valueMm = value === undefined ? '' : value.toFixed(1);
    }
  }
}

/** Crea il campione colore inline del pannello. */
function swatch(color: string): HTMLElement {
  const element = document.createElement('span');
  element.className = 'color-swatch';
  element.style.backgroundColor = color;
  element.setAttribute('aria-hidden', 'true');
  return element;
}

/** Etichetta HTML di una quota, colorata come il proprio asse. */
function createMeasureLabel(axis: MeasureAxis, text: string): HTMLElement {
  const label = document.createElement('span');
  label.className = `measure-label measure-label--${axis}`;
  label.dataset.measureLabel = axis;
  label.textContent = text;
  return label;
}

/** Aggiunge alla scena le luci usate sia dal modale dettagli sia dalle miniature generate. */
export function addPreviewLights(scene: Scene): void {
  scene.add(new AmbientLight(0xffffff, 1.6));
  const light = new DirectionalLight(0xffffff, 3);
  light.position.set(2, 3, 4);
  scene.add(light);
}

/** Crea il dialog nativo del modale dettagli con i selettori data-* attesi dal controller. */
export function createHoldDetailsDialog(): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = 'details-dialog';
  dialog.dataset.detailsDialog = '';
  dialog.setAttribute('aria-labelledby', 'details-title');
  // Markup statico: nome, set e codici della presa vengono inseriti in seguito solo come testo.
  dialog.innerHTML = `
    <header class="details-header">
      <div>
        <p class="eyebrow">Dettaglio presa</p>
        <h2 id="details-title" data-details-title>Dettagli presa</h2>
      </div>
      <button type="button" class="icon-button" data-close-details aria-label="Chiudi dettagli">×</button>
    </header>
    <div class="details-body">
      <div class="details-stage">
        <div class="details-viewport" data-details-viewport></div>
        <div class="details-labels" data-details-labels aria-hidden="true"></div>
        <label class="switch details-measure-switch">
          <input type="checkbox" role="switch" checked data-details-measure-toggle>
          <span class="switch-track" aria-hidden="true"></span>
          <span>Mostra misure</span>
        </label>
        <p class="details-hint">Trascina per ruotare · rotellina o pizzico per lo zoom</p>
      </div>
      <aside class="details-panel" aria-label="Informazioni sulla presa">
        <section class="details-section" aria-labelledby="details-registry-title">
          <h3 id="details-registry-title">Dati anagrafici</h3>
          <dl class="details-list">
            <div><dt>Set</dt><dd class="details-swatch-value" data-details-set></dd></div>
            <div hidden><dt>Disponibilità</dt><dd class="hold-availability" data-details-availability></dd></div>
            <div><dt>Tipologia</dt><dd data-details-type></dd></div>
            <div><dt>Ancoraggio</dt><dd data-details-anchoring></dd></div>
            <div><dt>Colore rilevato</dt><dd class="details-swatch-value details-mono" data-details-color></dd></div>
            <div><dt>Collider</dt><dd><span class="collider-state" data-details-collider></span></dd></div>
          </dl>
        </section>
        <section class="details-section" aria-labelledby="details-measures-title" data-details-measures>
          <h3 id="details-measures-title">Misure</h3>
          <dl class="measure-list">
            <div class="measure-row measure-row--x"><dt><span class="axis-key" aria-hidden="true">X</span>Larghezza</dt><dd data-measure-width>—</dd></div>
            <div class="measure-row measure-row--y"><dt><span class="axis-key" aria-hidden="true">Y</span>Altezza</dt><dd data-measure-height>—</dd></div>
            <div class="measure-row measure-row--z"><dt><span class="axis-key" aria-hidden="true">Z</span>Profondità</dt><dd data-measure-depth>—</dd></div>
          </dl>
          <p class="details-note">Ingombro massimo del modello. Z è la sporgenza dalla parete.</p>
        </section>
      </aside>
    </div>
  `;
  return dialog;
}

/** Scollega l'istanza; la risorsa modello dispone geometrie e materiali condivisi. */
function disposeInstanceOnly(object: Group): void {
  object.removeFromParent();
}
