import {
  Box3,
  BufferAttribute,
  Color,
  DirectionalLight,
  HemisphereLight,
  LinearSRGBColorSpace,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  WebGLRenderer,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { LocalCorrection } from '../api/types';
import { clickToNdc, fitCamera, holdMmToView, pickHoldPoint, type CameraFit } from './viewFrame';

/** Modalità di colore del visualizzatore. Le zone grip e lucido (fase 4) si aggiungeranno qui. */
export type ColorMode = 'scan' | 'final' | 'reconstructed';

/** Campo di vista delle camere, in gradi. */
export const FOV_DEG = 30;

/** Lato dell'anteprima (§6.10). */
export const PREVIEW_WIDTH = 1280;
export const PREVIEW_HEIGHT = 720;

/** Modello caricato da <code>view.glb</code>, con i colori per ogni modalità. */
export interface LoadedHold {
  root: Object3D;
  meshes: Mesh[];
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

const loader = new GLTFLoader();

/** Carica <code>view.glb</code> senza trasformazioni: le coordinate restano quelle del file (metri della presa). */
export async function loadHoldModel(url: string): Promise<LoadedHold> {
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  root.traverse((object) => {
    if ((object as Mesh).isMesh) {
      const mesh = object as Mesh;
      const geometry = mesh.geometry as BufferGeometry;
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      const scan = geometry.getAttribute('color');
      if (scan) geometry.userData.scanColor = scan;
      mesh.material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0, vertexColors: Boolean(scan) });
      meshes.push(mesh);
    }
  });
  const box = new Box3().setFromObject(root);
  return { root, meshes, min: { ...box.min }, max: { ...box.max } };
}

/** Colori di un vertice ricostruito (arancio) e misurato (grigio) nella modalità "parti ricostruite". */
const RECONSTRUCTED = [0.9, 0.35, 0.05];
const MEASURED = [0.55, 0.55, 0.55];

/** Applica una modalità di colore. <code>finalLinear</code> è il colore finale in RGB lineare. */
export function applyColorMode(model: LoadedHold, mode: ColorMode, finalLinear: readonly number[] | null | undefined): void {
  for (const mesh of model.meshes) {
    const geometry = mesh.geometry as BufferGeometry;
    const material = mesh.material as MeshStandardMaterial;
    const scan = geometry.userData.scanColor as BufferAttribute | undefined;
    if (mode === 'final' || !scan) {
      material.vertexColors = false;
      if (scan) geometry.setAttribute('color', scan);
      const [r, g, b] = finalLinear && finalLinear.length >= 3 ? finalLinear : [0.5, 0.5, 0.5];
      material.color = mode === 'final' ? new Color().setRGB(r, g, b, LinearSRGBColorSpace) : new Color(0xbbbbbb);
    } else if (mode === 'scan') {
      geometry.setAttribute('color', scan);
      material.vertexColors = true;
      material.color = new Color(0xffffff);
    } else {
      const flag = geometry.getAttribute('_reconstructed') ?? geometry.getAttribute('_RECONSTRUCTED');
      const count = geometry.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      for (let v = 0; v < count; v++) {
        const source = flag && flag.getX(v) > 0.5 ? RECONSTRUCTED : MEASURED;
        colors.set(source, v * 3);
      }
      geometry.setAttribute('color', new BufferAttribute(colors, 3));
      material.vertexColors = true;
      material.color = new Color(0xffffff);
    }
    material.needsUpdate = true;
  }
}

function addLights(scene: Scene, camera: PerspectiveCamera): void {
  scene.add(new HemisphereLight(0xffffff, 0x444444, 1.6));
  const key = new DirectionalLight(0xffffff, 1.8);
  key.position.set(0.3, 0.6, 1);
  camera.add(key);
  scene.add(camera);
}

function applyFit(camera: PerspectiveCamera, fit: CameraFit): void {
  camera.position.set(fit.position.x, fit.position.y, fit.position.z);
  camera.up.set(fit.up.x, fit.up.y, fit.up.z);
  camera.near = fit.near;
  camera.far = fit.far;
  camera.lookAt(fit.target.x, fit.target.y, fit.target.z);
  camera.updateProjectionMatrix();
}

/**
 * Visualizzatore 3D di una presa: rotazione e zoom con il mouse, modalità di colore, segni delle correzioni locali,
 * clic sul modello che restituisce il punto nel riferimento della presa (mm). Fondo trasparente.
 */
export class HoldViewer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV_DEG, 1, 0.001, 10);
  private readonly controls: OrbitControls;
  private readonly markers: Mesh[] = [];
  private readonly resizeObserver: ResizeObserver;
  private model: LoadedHold | null = null;
  private frame = 0;
  private downAt: { x: number; y: number } | null = null;

  /** Chiamata a ogni clic (non trascinamento): punto cliccato in mm della presa, oppure null fuori dal modello. */
  onPick: ((mm: [number, number, number] | null) => void) | null = null;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.classList.add('hold-canvas');
    addLights(this.scene, this.camera);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;
    this.controls.addEventListener('change', () => this.requestRender());
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', (event) => {
      this.downAt = { x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener('pointerup', (event) => {
      const start = this.downAt;
      this.downAt = null;
      if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4 || !this.model || !this.onPick) return;
      this.onPick(pickHoldPoint(clickToNdc(event.clientX, event.clientY, canvas.getBoundingClientRect()), this.camera, this.model.root));
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  /** Modello caricato. */
  get loaded(): LoadedHold | null {
    return this.model;
  }

  /** Mostra un modello (sostituisce il precedente) e lo inquadra. */
  show(model: LoadedHold): void {
    if (this.model) this.scene.remove(this.model.root);
    this.model = model;
    this.scene.add(model.root);
    this.fit();
  }

  /** Inquadra il modello. */
  fit(): void {
    if (!this.model) return;
    const fit = fitCamera(this.model.min, this.model.max, FOV_DEG, this.camera.aspect);
    applyFit(this.camera, fit);
    this.controls.target.set(fit.target.x, fit.target.y, fit.target.z);
    this.controls.update();
    this.requestRender();
  }

  /** Disegna le correzioni locali come sfere semitrasparenti del loro raggio. */
  setCorrections(corrections: readonly LocalCorrection[], pending: { center: number[]; radiusMm: number } | null = null): void {
    for (const marker of this.markers) {
      this.scene.remove(marker);
      marker.geometry.dispose();
      (marker.material as MeshStandardMaterial).dispose();
    }
    this.markers.length = 0;
    const items = [...corrections.map((item) => ({ ...item, pending: false })), ...(pending ? [{ mode: 'fill' as const, ...pending, pending: true }] : [])];
    for (const item of items) {
      const color = item.pending ? 0xffffff : item.mode === 'fill' ? 0x1f6feb : 0x2ea043;
      const sphere = new Mesh(
        new SphereGeometry(item.radiusMm / 1000, 24, 16),
        new MeshStandardMaterial({ color, transparent: true, opacity: item.pending ? 0.35 : 0.45, depthWrite: false }),
      );
      const position = holdMmToView(item.center);
      sphere.position.set(position.x, position.y, position.z);
      sphere.renderOrder = 2;
      this.markers.push(sphere);
      this.scene.add(sphere);
    }
    this.requestRender();
  }

  /** Ridisegna al prossimo fotogramma. */
  requestRender(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.renderer.render(this.scene, this.camera);
    });
  }

  private resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  /** Libera le risorse WebGL. */
  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.setCorrections([]);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

let previewRenderer: WebGLRenderer | null = null;

/**
 * Anteprima della presa (§6.10): PNG 1280×720 con canale alfa e fondo trasparente, nel colore finale, senza piano
 * d'appoggio né colore di fondo. Usa un solo renderer fuori schermo per tutte le anteprime.
 */
export async function renderPreview(model: LoadedHold, finalLinear: readonly number[] | null | undefined): Promise<Blob> {
  if (!previewRenderer) {
    previewRenderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
    previewRenderer.setPixelRatio(1);
    previewRenderer.setSize(PREVIEW_WIDTH, PREVIEW_HEIGHT, false);
  }
  const renderer = previewRenderer;
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  scene.background = null;
  const camera = new PerspectiveCamera(FOV_DEG, PREVIEW_WIDTH / PREVIEW_HEIGHT, 0.001, 10);
  addLights(scene, camera);
  applyColorMode(model, 'final', finalLinear);
  const parent = model.root.parent;
  scene.add(model.root);
  try {
    applyFit(camera, fitCamera(model.min, model.max, FOV_DEG, PREVIEW_WIDTH / PREVIEW_HEIGHT, undefined, 1.08));
    renderer.clear(true, true, true);
    renderer.render(scene, camera);
    return await new Promise<Blob>((resolve, reject) =>
      renderer.domElement.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Anteprima non generata dal browser.'))), 'image/png'),
    );
  } finally {
    scene.remove(model.root);
    if (parent) parent.add(model.root);
  }
}
