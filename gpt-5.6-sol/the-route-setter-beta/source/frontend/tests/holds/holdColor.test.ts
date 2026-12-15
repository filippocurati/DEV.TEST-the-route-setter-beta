import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Texture,
} from 'three';
import type { HoldManifest } from '../../src/api/holdApi';
import { applyHoldColor } from '../../src/holds/holdColor';
import { loadHoldModel } from '../../src/holds/holdResources';

const { parse } = vi.hoisted(() => ({ parse: vi.fn() }));
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    parseAsync() { return parse(); }
  },
}));

/** Crea un modello con materiali, texture base, normal map e colori per vertice. */
function texturedModel() {
  const map = new Texture();
  const normalMap = new Texture();
  const roughnessMap = new Texture();
  const standard = new MeshStandardMaterial({ map, normalMap, roughnessMap, vertexColors: true, color: 0x123456 });
  const basic = new MeshBasicMaterial({ color: 0xffffff });
  const root = new Group();
  root.add(new Mesh(new BoxGeometry(), standard), new Mesh(new BoxGeometry(), [standard, basic]));
  return { root, standard, basic, map, normalMap, roughnessMap };
}

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('colore del set sui materiali', () => {
  it('imposta il colore in spazio lineare, rimuove texture base e colori per vertice e conserva le altre mappe', () => {
    const { root, standard, basic, map, normalMap, roughnessMap } = texturedModel();
    const disposeMap = vi.spyOn(map, 'dispose');
    const disposeNormal = vi.spyOn(normalMap, 'dispose');
    applyHoldColor(root, '#C0392B');
    const expected = new Color().set('#C0392B');
    for (const material of [standard, basic]) {
      expect(material.color.equals(expected)).toBe(true);
      expect(material.map).toBeNull();
      expect(material.vertexColors).toBe(false);
    }
    // Color.set converte da sRGB a lineare: il valore interno differisce dal byte esadecimale grezzo.
    expect(standard.color.r).toBeCloseTo(new Color().setRGB(0xc0 / 255, 0x39 / 255, 0x2b / 255, 'srgb').r, 6);
    expect(standard.color.getHexString()).toBe('c0392b');
    expect(standard.normalMap).toBe(normalMap);
    expect(standard.roughnessMap).toBe(roughnessMap);
    expect(disposeMap).toHaveBeenCalledTimes(1);
    expect(disposeNormal).not.toHaveBeenCalled();
  });

  it('non libera una texture base ancora usata in un altro slot', () => {
    const shared = new Texture();
    const material = new MeshStandardMaterial({ map: shared, emissiveMap: shared });
    const root = new Mesh(new BoxGeometry(), material);
    const dispose = vi.spyOn(shared, 'dispose');
    applyHoldColor(root, '#00ff00');
    expect(material.map).toBeNull();
    expect(material.emissiveMap).toBe(shared);
    expect(dispose).not.toHaveBeenCalled();
  });
});

describe('cache dei modelli per colore', () => {
  const definition: HoldManifest = {
    id: 'Hold1', previewUrl: null, modelUrl: '/api/hold-sets/set-a/holds/Hold1/model',
    colliderUrl: null, colliderStatus: 'Ready', optionalAssetUrls: [],
  };

  it('separa template e materiali per colore senza sporcare quelli originali', async () => {
    vi.stubGlobal('window', { location: { href: 'http://localhost/' } });
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal('fetch', fetchMock);
    const models = [texturedModel(), texturedModel(), texturedModel()];
    parse.mockImplementation(async () => ({ scene: models[parse.mock.calls.length - 1].root }));

    const red = await loadHoldModel(definition, { color: '#ff0000' });
    const redAgain = await loadHoldModel(definition, { color: '#FF0000' });
    const blue = await loadHoldModel(definition, { color: '#0000ff' });
    const original = await loadHoldModel(definition);

    expect(redAgain.template).toBe(red.template);
    expect(blue.template).not.toBe(red.template);
    expect(original.template).not.toBe(red.template);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(models[0].standard.color.getHexString()).toBe('ff0000');
    expect(models[1].standard.color.getHexString()).toBe('0000ff');
    expect(models[2].standard.color.getHex()).toBe(0x123456);
    expect(models[2].standard.map).toBe(models[2].map);

    // Le istanze condividono i materiali del proprio template colorato.
    const instance = red.createInstance();
    const mesh = instance.children[0] as Mesh;
    expect(mesh.material).toBe(models[0].standard);
    for (const resource of [red, redAgain, blue, original]) resource.dispose();
  });
});
