import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { applyGlossReflections, getGlossEnvironment } from '../../src/holds/glossEnvironment';
import { disposeObject3D } from '../../src/holds/holdResources';

function modelWith(...materials: MeshStandardMaterial[]): Group {
  const root = new Group();
  materials.forEach((material) => root.add(new Mesh(new BoxGeometry(), material)));
  return root;
}

describe('applyGlossReflections', () => {
  it('assegna l ambiente condiviso ai soli materiali lucidi', () => {
    const gloss = new MeshStandardMaterial({ roughness: 0.12 });
    const grip = new MeshStandardMaterial({ roughness: 0.95 });
    const existing = new MeshStandardMaterial({ roughness: 0.85 });
    applyGlossReflections(modelWith(gloss, grip, existing));
    expect(gloss.envMap).toBe(getGlossEnvironment());
    expect(grip.envMap).toBeNull();
    expect(existing.envMap).toBeNull();
  });

  it('non sostituisce un ambiente gia presente nel materiale', () => {
    const own = new Texture();
    const gloss = new MeshStandardMaterial({ roughness: 0.1, envMap: own });
    applyGlossReflections(modelWith(gloss));
    expect(gloss.envMap).toBe(own);
  });

  it('il rilascio di un modello non rilascia l ambiente condiviso', () => {
    const disposed = vi.fn();
    getGlossEnvironment().addEventListener('dispose', disposed);
    const root = modelWith(new MeshStandardMaterial({ roughness: 0.1 }));
    applyGlossReflections(root);
    disposeObject3D(root);
    expect(disposed).not.toHaveBeenCalled();
  });
});
