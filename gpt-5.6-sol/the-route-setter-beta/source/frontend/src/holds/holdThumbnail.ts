import {
  ACESFilmicToneMapping,
  Group,
  LoadingManager,
  MathUtils,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addPreviewLights } from '../catalog/holdDetailsModal';
import { AppError, toAppError } from '../errors/AppError';
import { applyGlossReflections } from './glossEnvironment';
import { assertSupportedGlb, disposeObject3D, normalizeForPreview } from './holdResources';

/** Dimensioni delle miniature PNG, in linea con il rapporto 4:3 delle card. */
export const THUMBNAIL_WIDTH = 512;
export const THUMBNAIL_HEIGHT = 384;
const FIELD_OF_VIEW_DEGREES = 30;
/** Direzione di osservazione: frontale da +Z, leggermente dall'alto e da destra. */
const VIEW_DIRECTION = new Vector3(0.28, 0.32, 1).normalize();

/**
 * Genera miniature PNG dei modelli GLB con un solo renderer WebGL offscreen riusato per un intero
 * batch: i contesti WebGL sono limitati, quindi chiamare sempre dispose al termine.
 */
export class HoldThumbnailRenderer {
  private renderer: WebGLRenderer | undefined;
  private disposed = false;

  /** Prepara il generatore; il contesto WebGL viene creato solo al primo render. */
  constructor(
    private readonly width = THUMBNAIL_WIDTH,
    private readonly height = THUMBNAIL_HEIGHT,
  ) {}

  /** Renderizza il GLB con i suoi materiali originali su sfondo trasparente e restituisce il PNG. */
  async render(bytes: ArrayBuffer): Promise<Blob> {
    if (this.disposed) throw new AppError('Generatore di anteprime gia rilasciato.', { category: 'Rendering' });
    let model: Group | undefined;
    try {
      model = await parseHoldGlb(bytes);
      return await this.renderModel(model);
    } catch (error) {
      throw toAppError(error, 'Impossibile generare l’anteprima della presa.', { category: 'Rendering' });
    } finally {
      if (model) disposeObject3D(model);
    }
  }

  /**
   * Renderizza un modello gia caricato senza modificarne i materiali. Il modello viene centrato
   * e agganciato temporaneamente a una scena propria; la proprieta resta al chiamante.
   */
  async renderModel(model: Group): Promise<Blob> {
    if (this.disposed) throw new AppError('Generatore di anteprime gia rilasciato.', { category: 'Rendering' });
    const root = new Scene();
    const previousParent = model.parent;
    const previousPosition = model.position.clone();
    try {
      const { size } = normalizeForPreview(model);
      root.add(model);
      addPreviewLights(root);

      const camera = new PerspectiveCamera(FIELD_OF_VIEW_DEGREES, this.width / this.height, 0.001, 1000);
      const radius = Math.max(size.length() / 2, 0.001);
      const distance = fitDistance(camera, size);
      camera.position.copy(VIEW_DIRECTION).multiplyScalar(distance);
      camera.near = Math.max(distance - radius * 2, distance / 1000);
      camera.far = distance + radius * 2;
      camera.lookAt(new Vector3());
      camera.updateProjectionMatrix();

      const renderer = this.ensureRenderer();
      renderer.render(root, camera);
      return await canvasToPng(renderer.domElement);
    } catch (error) {
      throw toAppError(error, 'Impossibile generare l’anteprima della presa.', { category: 'Rendering' });
    } finally {
      // Restituisce il modello intatto: posizione e genitore originali, luci della scena rilasciate.
      root.remove(model);
      model.position.copy(previousPosition);
      if (previousParent) previousParent.add(model);
      model.updateWorldMatrix(true, true);
    }
  }

  /** Rilascia il contesto WebGL; il generatore non e piu utilizzabile. */
  dispose(): void {
    this.disposed = true;
    const renderer = this.renderer;
    this.renderer = undefined;
    if (!renderer) return;
    try { renderer.dispose(); } catch { /* Prosegue il rilascio. */ }
    try { renderer.forceContextLoss(); } catch { /* Contesto gia perso. */ }
  }

  /** Crea al primo uso il renderer offscreen con sfondo trasparente. */
  private ensureRenderer(): WebGLRenderer {
    if (!this.renderer) {
      const canvas = document.createElement('canvas');
      const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.outputColorSpace = SRGBColorSpace;
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.setPixelRatio(1);
      renderer.setSize(this.width, this.height, false);
      renderer.setClearColor(0x000000, 0);
      this.renderer = renderer;
    }
    return this.renderer;
  }
}

/**
 * Interpreta i byte di un GLB con i materiali originali. Le texture esterne mancanti non bloccano
 * il caricamento; i GLB compressi non supportati vengono rifiutati con un messaggio esplicito.
 * Il chiamante deve rilasciare il modello con disposeObject3D.
 */
export async function parseHoldGlb(bytes: ArrayBuffer): Promise<Group> {
  assertSupportedGlb(bytes);
  const manager = new LoadingManager();
  manager.onError = () => {};
  const gltf = await new GLTFLoader(manager).parseAsync(bytes.slice(0), '');
  applyGlossReflections(gltf.scene);
  return gltf.scene;
}

/**
 * Distanza minima lungo VIEW_DIRECTION perché tutti gli spigoli del box centrato nell'origine
 * rientrino nel frustum, con un piccolo margine: inquadra stretto anche le prese piatte.
 */
function fitDistance(camera: PerspectiveCamera, size: Vector3): number {
  camera.position.copy(VIEW_DIRECTION);
  camera.lookAt(new Vector3());
  camera.updateMatrixWorld(true);
  const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const tanVertical = Math.tan(MathUtils.degToRad(FIELD_OF_VIEW_DEGREES / 2));
  const tanHorizontal = tanVertical * camera.aspect;
  const half = size.clone().multiplyScalar(0.5);
  let distance = 0;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new Vector3(sx * half.x, sy * half.y, sz * half.z);
        const towardCamera = corner.dot(VIEW_DIRECTION);
        distance = Math.max(
          distance,
          towardCamera + Math.abs(corner.dot(right)) / tanHorizontal,
          towardCamera + Math.abs(corner.dot(up)) / tanVertical,
        );
      }
    }
  }
  return Math.max(distance * 1.08, 0.01);
}

/** Converte il contenuto del canvas in PNG. */
function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob && blob.size > 0) resolve(blob);
      else reject(new AppError('Impossibile codificare l’anteprima PNG.', { category: 'Rendering' }));
    }, 'image/png');
  });
}
