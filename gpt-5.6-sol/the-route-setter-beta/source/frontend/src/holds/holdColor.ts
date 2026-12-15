import { Color, Material, Mesh, Object3D, Texture } from 'three';

/** Materiale con colore base (MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, ...). */
type ColorMaterial = Material & { color: Color; map?: Texture | null; vertexColors: boolean };

/** Indica se il materiale espone un colore base modificabile. */
function hasBaseColor(material: Material): material is ColorMaterial {
  return (material as Partial<ColorMaterial>).color instanceof Color;
}

/**
 * Applica il colore del set a tutti i materiali di un modello: imposta il colore base (convertito
 * da sRGB a lineare da `Color.set`), rimuove la texture base e i colori per vertice, lasciando
 * intatte normal, roughness e le altre mappe. Le texture base non piu referenziate vengono liberate.
 * Va applicato solo a modelli posseduti in esclusiva (template per colore o modelli usa e getta).
 */
export function applyHoldColor(root: Object3D, color: string): void {
  const target = new Color().set(color);
  const removedMaps = new Set<Texture>();
  const materials = new Set<Material>();
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
    }
  });
  for (const material of materials) {
    if (!hasBaseColor(material)) continue;
    material.color.copy(target);
    if (material.map) {
      removedMaps.add(material.map);
      material.map = null;
    }
    material.vertexColors = false;
    material.needsUpdate = true;
  }
  // Una texture base ancora usata in un altro slot (es. emissiveMap) non va liberata.
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) removedMaps.delete(value);
    }
  }
  removedMaps.forEach(texture => texture.dispose());
}
