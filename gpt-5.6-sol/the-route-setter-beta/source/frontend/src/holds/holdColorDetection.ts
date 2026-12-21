import { BufferAttribute, Color, InterleavedBufferAttribute, Material, Mesh, Object3D, SRGBColorSpace, Texture, Vector3 } from 'three';
import { linearRgbToHex, srgbToLinear, type Rgb } from './colorSimilarity';

/**
 * Restituisce il colore medio di una texture in spazio lineare, oppure null se la texture non e
 * leggibile. Iniettabile per i test senza DOM.
 */
export type TextureSampler = (texture: Texture) => Rgb | null;

/** Lato del canvas su cui viene ridotta la texture per stimarne il colore medio. */
const SAMPLE_SIZE = 16;

/** Materiale con colore base e mappe opzionali (MeshStandardMaterial, MeshBasicMaterial, ...). */
type AlbedoMaterial = Material & { color?: Color; map?: Texture | null; vertexColors?: boolean };

/** Attributo geometrico leggibile per indice. */
type ReadableAttribute = BufferAttribute | InterleavedBufferAttribute;

/**
 * Stima il colore d'albedo di una presa come media pesata per area dei triangoli in spazio
 * lineare: per ogni triangolo `baseColorFactor` × colore medio della texture base × media dei
 * vertex color (se il materiale li usa). Il risultato e convertito in `#RRGGBB` sRGB.
 * Restituisce null se il modello non ha superfici o se una texture base non e leggibile.
 */
export function detectHoldColor(root: Object3D, sampleTexture: TextureSampler = sampleTextureOnCanvas): string | null {
  root.updateWorldMatrix(true, true);
  const textureCache = new Map<Texture, Rgb | null>();
  const sum = { r: 0, g: 0, b: 0 };
  let totalArea = 0;
  let unreadable = false;
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();

  root.traverse((object) => {
    if (unreadable || !(object instanceof Mesh)) return;
    const geometry = object.geometry;
    const position = geometry?.getAttribute('position') as ReadableAttribute | undefined;
    if (!position) return;
    const vertexColors = geometry.getAttribute('color') as ReadableAttribute | undefined;
    const index = geometry.getIndex();
    const triangleCount = Math.floor((index ? index.count : position.count) / 3);
    const materials: readonly AlbedoMaterial[] = Array.isArray(object.material) ? object.material : [object.material];
    const groups = Array.isArray(object.material) && geometry.groups.length > 0
      ? geometry.groups
      : [{ start: 0, count: triangleCount * 3, materialIndex: 0 }];

    for (const group of groups) {
      const material = materials[group.materialIndex ?? 0];
      if (!material || material.visible === false) continue;
      const albedo = materialAlbedo(material, textureCache, sampleTexture);
      if (!albedo) {
        unreadable = true;
        return;
      }
      const useVertexColors = material.vertexColors === true && vertexColors !== undefined;
      const end = Math.min(group.start + group.count, triangleCount * 3);
      for (let corner = group.start; corner + 2 < end; corner += 3) {
        const i0 = index ? index.getX(corner) : corner;
        const i1 = index ? index.getX(corner + 1) : corner + 1;
        const i2 = index ? index.getX(corner + 2) : corner + 2;
        a.fromBufferAttribute(position, i0).applyMatrix4(object.matrixWorld);
        b.fromBufferAttribute(position, i1).applyMatrix4(object.matrixWorld);
        c.fromBufferAttribute(position, i2).applyMatrix4(object.matrixWorld);
        const area = b.sub(a).cross(c.sub(a)).length() / 2;
        if (!(area > 0) || !Number.isFinite(area)) continue;
        let r = albedo.r;
        let g = albedo.g;
        let bl = albedo.b;
        if (useVertexColors) {
          r *= (vertexColors.getX(i0) + vertexColors.getX(i1) + vertexColors.getX(i2)) / 3;
          g *= (vertexColors.getY(i0) + vertexColors.getY(i1) + vertexColors.getY(i2)) / 3;
          bl *= (vertexColors.getZ(i0) + vertexColors.getZ(i1) + vertexColors.getZ(i2)) / 3;
        }
        sum.r += r * area;
        sum.g += g * area;
        sum.b += bl * area;
        totalArea += area;
      }
    }
  });

  if (unreadable || totalArea <= 0) return null;
  return linearRgbToHex({ r: sum.r / totalArea, g: sum.g / totalArea, b: sum.b / totalArea });
}

/** Colore base lineare del materiale moltiplicato per il colore medio della sua texture base. */
function materialAlbedo(
  material: AlbedoMaterial,
  cache: Map<Texture, Rgb | null>,
  sampleTexture: TextureSampler,
): Rgb | null {
  const base = material.color instanceof Color ? material.color : new Color(1, 1, 1);
  const map = material.map;
  if (!map) return { r: base.r, g: base.g, b: base.b };
  if (!cache.has(map)) {
    let sampled: Rgb | null = null;
    try {
      sampled = sampleTexture(map);
    } catch {
      sampled = null;
    }
    cache.set(map, sampled);
  }
  const texel = cache.get(map);
  return texel ? { r: base.r * texel.r, g: base.g * texel.g, b: base.b * texel.b } : null;
}

/**
 * Campionatore predefinito: riduce l'immagine della texture su un canvas 16×16 e ne calcola la
 * media in spazio lineare, pesata per l'alfa dei pixel. Le texture sRGB vengono linearizzate.
 */
export function sampleTextureOnCanvas(texture: Texture): Rgb | null {
  const image = texture.image as CanvasImageSource | undefined;
  if (!image || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  const { data } = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  const decode = texture.colorSpace === SRGBColorSpace ? srgbToLinear : (value: number) => value;
  let r = 0;
  let g = 0;
  let b = 0;
  let weight = 0;
  for (let offset = 0; offset < data.length; offset += 4) {
    const alpha = data[offset + 3] / 255;
    if (alpha === 0) continue;
    r += decode(data[offset] / 255) * alpha;
    g += decode(data[offset + 1] / 255) * alpha;
    b += decode(data[offset + 2] / 255) * alpha;
    weight += alpha;
  }
  return weight > 0 ? { r: r / weight, g: g / weight, b: b / weight } : null;
}
