import {
  DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, LinearSRGBColorSpace,
  Mesh, MeshStandardMaterial, Object3D, RGBAFormat, type Texture,
} from 'three';

/** Rugosita sotto la quale una superficie e trattata come lucida e riceve i riflessi. */
export const GLOSS_ROUGHNESS_LIMIT = 0.4;

const WIDTH = 256;
const HEIGHT = 128;

let sharedEnvironment: DataTexture | undefined;

/**
 * Ambiente da studio condiviso, generato in memoria: fondo scuro e pannelli luminosi sfumati.
 * Il fondo resta scuro perche la luce diffusa e gia data dalle luci delle scene.
 */
export function getGlossEnvironment(): DataTexture {
  if (sharedEnvironment) return sharedEnvironment;
  const data = new Uint16Array(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y += 1) {
    // Prima riga in basso: elevazione da -90 a +90 gradi.
    const elevation = ((y + 0.5) / HEIGHT) * 180 - 90;
    for (let x = 0; x < WIDTH; x += 1) {
      const azimuth = ((x + 0.5) / WIDTH) * 360;
      const base = 0.05 + 0.12 * Math.max(0, Math.sin((elevation * Math.PI) / 180));
      // Pannelli alti e bassi, uno ogni 90 gradi: riflessi anche sui fianchi rivolti verso il basso.
      const panelOffset = Math.abs(((azimuth + 20) % 90) - 45);
      const panel = softStep(14, 11, panelOffset) * (softStep(12, 16, elevation) * softStep(62, 57, elevation)
        + softStep(-58, -54, elevation) * softStep(-10, -14, elevation));
      const value = DataUtils.toHalfFloat(base + panel * 7);
      const offset = (y * WIDTH + x) * 4;
      data[offset] = value;
      data[offset + 1] = value;
      data[offset + 2] = value;
      data[offset + 3] = DataUtils.toHalfFloat(1);
    }
  }
  const texture = new DataTexture(data, WIDTH, HEIGHT, RGBAFormat, HalfFloatType);
  texture.name = 'gloss-environment';
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = LinearSRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  sharedEnvironment = texture;
  return texture;
}

/** Indica se la texture e l'ambiente condiviso, che non appartiene al singolo modello. */
export function isGlossEnvironment(texture: Texture): boolean {
  return texture === sharedEnvironment;
}

/** Assegna l'ambiente ai soli materiali lucidi del modello che non ne hanno gia uno. */
export function applyGlossReflections(root: Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!(material instanceof MeshStandardMaterial) || material.envMap) continue;
      if (material.roughnessMap || material.roughness >= GLOSS_ROUGHNESS_LIMIT) continue;
      material.envMap = getGlossEnvironment();
      material.needsUpdate = true;
    }
  });
}

/** Gradino sfumato fra due soglie, anche decrescente. */
function softStep(from: number, to: number, value: number): number {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
}
