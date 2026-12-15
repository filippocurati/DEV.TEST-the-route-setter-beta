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
import { holdDisplayName, type HoldManifest } from '../api/holdApi';
import { loadHoldModel, normalizeForPreview, type HoldModelResource } from '../holds/holdResources';

/** Gestisce il modale dettagli con renderer e risorse creati e distrutti a ogni apertura. */
export class HoldDetailsModal {
  private readonly dialog: HTMLDialogElement;
  private readonly title: HTMLElement;
  private readonly viewport: HTMLElement;
  private readonly holdColor: string | null;
  private cleanup: (() => void) | undefined;
  private generation = 0;

  /** Collega il controller agli elementi del dialog già presenti nella pagina; il colore del set tinge il modello. */
  constructor(dialog: HTMLDialogElement, holdColor: string | null = null) {
    this.dialog = dialog;
    this.holdColor = holdColor;
    this.title = dialog.querySelector<HTMLElement>('[data-details-title]')!;
    this.viewport = dialog.querySelector<HTMLElement>('[data-details-viewport]')!;
    dialog.querySelector<HTMLButtonElement>('[data-close-details]')!
      .addEventListener('click', () => this.close());
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.close();
    });
    dialog.addEventListener('close', () => {
      // Un close accodato dall'apertura precedente non deve chiudere quella nuova.
      if (!dialog.open) this.close();
    });
  }

  /** Carica una preview isolata; solo l'apertura corrente propaga errori al chiamante. */
  async open(hold: HoldManifest): Promise<void> {
    this.close();
    const generation = this.generation;
    let resource: HoldModelResource | undefined;
    let object: Group | undefined;
    let renderer: WebGLRenderer | undefined;
    let controls: OrbitControls | undefined;
    let observer: ResizeObserver | undefined;
    let disposed = false;
    /** Libera anche un'anteprima inizializzata solo parzialmente. */
    const cleanup = (): void => {
      if (disposed) return;
      disposed = true;
      // Ogni risorsa viene rilasciata anche se un altro rilascio fallisce.
      for (const release of [
        () => observer?.disconnect(),
        () => controls?.dispose(),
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
      this.title.textContent = `Dettagli ${holdDisplayName(hold)}`;
      this.viewport.textContent = 'Caricamento modello...';
      this.dialog.showModal();

      const loaded = this.holdColor ? await loadHoldModel(hold, { color: this.holdColor }) : await loadHoldModel(hold);
      if (generation !== this.generation || !this.dialog.open) {
        loaded.dispose();
        return;
      }
      resource = loaded;

      this.viewport.textContent = '';
      const scene = new Scene();
      scene.background = new Color(0x121816);
      object = resource.createInstance();
      const { size } = normalizeForPreview(object);
      scene.add(object);
      addPreviewLights(scene);

      const camera = new PerspectiveCamera(40, 1, 0.001, 100_000);
      const maxDimension = Math.max(size.x, size.y, size.z, 0.1);
      camera.position.set(0, maxDimension * 0.1, (maxDimension / 2) / Math.tan(MathUtils.degToRad(20)) * 1.5);
      camera.lookAt(new Vector3());
      camera.near = Math.max(maxDimension / 10_000, 0.001);
      camera.far = maxDimension * 100;
      camera.updateProjectionMatrix();

      renderer = new WebGLRenderer({ antialias: true });
      renderer.outputColorSpace = SRGBColorSpace;
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.domElement.dataset.detailsCanvas = 'true';
      this.viewport.append(renderer.domElement);
      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, 0, 0);

      /** Ignora i callback rimasti in coda dopo la chiusura. */
      const render = (): void => {
        if (!disposed) renderer!.render(scene, camera);
      };
      controls.addEventListener('change', render);
      /** Adatta la proiezione alle dimensioni correnti della viewport dettagli. */
      const resize = (): void => {
        if (disposed) return;
        const width = Math.max(this.viewport.clientWidth, 1);
        const height = Math.max(this.viewport.clientHeight, 1);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer!.setSize(width, height, false);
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
  // Markup statico: il titolo della presa viene inserito in seguito solo come testo.
  dialog.innerHTML = `
    <header>
      <div>
        <p class="eyebrow">Anteprima 3D</p>
        <h2 id="details-title" data-details-title>Dettagli presa</h2>
      </div>
      <button type="button" class="icon-button" data-close-details aria-label="Chiudi dettagli">×</button>
    </header>
    <div class="details-viewport" data-details-viewport></div>
  `;
  return dialog;
}

/** Scollega l'istanza; la risorsa modello dispone geometrie e materiali condivisi. */
function disposeInstanceOnly(object: Group): void {
  object.removeFromParent();
}
