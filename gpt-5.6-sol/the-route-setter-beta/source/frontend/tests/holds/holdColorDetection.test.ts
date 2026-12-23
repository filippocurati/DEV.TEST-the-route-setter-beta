import { describe, expect, it, vi } from 'vitest';
import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Texture, type MeshStandardMaterialParameters,
} from 'three';
import { linearRgbToHex } from '../../src/holds/colorSimilarity';
import { detectHoldColor, type TextureSampler } from '../../src/holds/holdColorDetection';

/** Materiale con colore base espresso in spazio lineare (come baseColorFactor del glTF). */
function linearMaterial(r: number, g: number, b: number, extra: MeshStandardMaterialParameters = {}): MeshStandardMaterial {
  const material = new MeshStandardMaterial(extra);
  material.color = new Color(r, g, b);
  return material;
}

/** Quadrato di lato `size` (area size²) nel piano XY. */
function square(size: number, material: MeshStandardMaterial | MeshBasicMaterial): Mesh {
  return new Mesh(new PlaneGeometry(size, size), material);
}

const noTexture: TextureSampler = () => { throw new Error('nessuna texture attesa'); };

describe('rilevamento del colore della presa', () => {
  it('restituisce il baseColorFactor convertito in sRGB', () => {
    const root = new Group();
    root.add(square(0.1, linearMaterial(1, 0.6038273388553378, 0)));
    expect(detectHoldColor(root, noTexture)).toBe('#FFCC00');
  });

  it('pesa ogni superficie per la propria area, in spazio lineare', () => {
    const root = new Group();
    const big = square(0.3, linearMaterial(1, 0, 0));
    const small = square(0.1, linearMaterial(0, 0, 1));
    root.add(big, small);
    // Area 9:1 → rosso lineare 0,9 e blu lineare 0,1.
    expect(detectHoldColor(root, noTexture)).toBe(linearRgbToHex({ r: 0.9, g: 0, b: 0.1 }));
  });

  it('considera le trasformazioni del modello nel calcolo delle aree', () => {
    const root = new Group();
    const red = square(0.1, linearMaterial(1, 0, 0));
    red.scale.set(3, 3, 1);
    root.add(red, square(0.1, linearMaterial(0, 0, 1)));
    expect(detectHoldColor(root, noTexture)).toBe(linearRgbToHex({ r: 0.9, g: 0, b: 0.1 }));
  });

  it('moltiplica per la media dei vertex color del triangolo', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    geometry.setAttribute('color', new Float32BufferAttribute([0.5, 1, 1, 0.5, 1, 1, 0.5, 0.25, 1], 3));
    const root = new Group();
    root.add(new Mesh(geometry, linearMaterial(1, 1, 0.5, { vertexColors: true })));
    expect(detectHoldColor(root, noTexture)).toBe(linearRgbToHex({ r: 0.5, g: 0.75, b: 0.5 }));

    // Senza vertexColors nel materiale l'attributo viene ignorato, come nel rendering.
    const plain = new Group();
    plain.add(new Mesh(geometry, linearMaterial(1, 1, 0.5)));
    expect(detectHoldColor(plain, noTexture)).toBe(linearRgbToHex({ r: 1, g: 1, b: 0.5 }));
  });

  it('moltiplica per il colore medio della texture base campionata una volta sola', () => {
    const map = new Texture();
    const sampler = vi.fn<Parameters<TextureSampler>, ReturnType<TextureSampler>>(() => ({ r: 0.5, g: 0.25, b: 1 }));
    const material = linearMaterial(0.8, 1, 0.5, { map });
    const root = new Group();
    root.add(square(0.1, material), square(0.1, material));
    expect(detectHoldColor(root, sampler)).toBe(linearRgbToHex({ r: 0.4, g: 0.25, b: 0.5 }));
    expect(sampler).toHaveBeenCalledTimes(1);
    expect(sampler).toHaveBeenCalledWith(map);
  });

  it('rinuncia se una texture base non e leggibile o il modello non ha superfici', () => {
    const root = new Group();
    root.add(square(0.1, linearMaterial(1, 1, 1, { map: new Texture() })));
    expect(detectHoldColor(root, () => null)).toBeNull();
    expect(detectHoldColor(root, () => { throw new Error('canvas contaminato'); })).toBeNull();
    expect(detectHoldColor(new Group(), noTexture)).toBeNull();
  });

  it('usa il materiale di ciascun gruppo nelle mesh multi-materiale', () => {
    const geometry = new PlaneGeometry(1, 1);
    geometry.clearGroups();
    geometry.addGroup(0, 3, 0);
    geometry.addGroup(3, 3, 1);
    const root = new Group();
    root.add(new Mesh(geometry, [linearMaterial(1, 0, 0), linearMaterial(0, 1, 0)]));
    expect(detectHoldColor(root, noTexture)).toBe(linearRgbToHex({ r: 0.5, g: 0.5, b: 0 }));
  });
});
