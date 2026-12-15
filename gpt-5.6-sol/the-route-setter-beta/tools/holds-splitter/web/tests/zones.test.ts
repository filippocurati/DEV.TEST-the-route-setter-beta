import { Box3, BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { appearanceFromInfo } from '../src/holds/previews';
import { previewKey } from '../src/holds/review';
import { applyColorMode, smoothedPositions, zoneData, type LoadedHold } from '../src/holds/viewer';
import {
  GLOSSY,
  GLOSSY_ROUGHNESS,
  GRIP,
  GRIP_ROUGHNESS,
  ZoneEditor,
  brushTriangles,
  buildZoneMesh,
  describeFractions,
  describeProposal,
  floodFill,
  groupedIndex,
  hasFlaggedVertex,
  labelsFromFilled,
  labelsFromReconstructed,
  labelsFromVertexFlags,
  linearToLab,
  majoritySmooth,
  parseSmoothing,
  robustMean,
  taubinSmooth,
  zoneFractions,
  zoneMaterials,
  zoneMeanColors,
} from '../src/holds/zones';

/** Cubo di lato 1 con 4 vertici propri per faccia (come una mesh con normali per faccia): 12 triangoli. */
function cube(): { positions: number[]; index: number[] } {
  const faces = [
    [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]],
    [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]],
    [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]],
  ];
  const positions: number[] = [];
  const index: number[] = [];
  for (const face of faces) {
    const base = positions.length / 3;
    for (const p of face) positions.push(...p);
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { positions, index };
}

/** Griglia piana n×n di quadrati (2 triangoli ciascuno), lato 1; colore per vertice da una funzione di x. */
function grid(n: number, color: (x: number) => number[]): { positions: number[]; index: number[]; colors: number[] } {
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      positions.push(i, j, 0);
      colors.push(...color(i));
    }
  }
  const id = (i: number, j: number) => j * (n + 1) + i;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      index.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
    }
  }
  return { positions, index, colors };
}

const RED = [0.6, 0.05, 0.05];
const BLUE = [0.05, 0.1, 0.6];

describe('conversione Lab', () => {
  it('coincide con LabColor.FromLinear di C#', () => {
    const [l, a, b] = linearToLab(1, 1, 1);
    expect(l).toBeCloseTo(100, 3);
    expect(Math.abs(a)).toBeLessThan(0.01);
    expect(Math.abs(b)).toBeLessThan(0.01);
    const grey = linearToLab(0.18, 0.18, 0.18);
    expect(grey[0]).toBeCloseTo(49.5, 0);
    const red = linearToLab(1, 0, 0);
    expect(red[0]).toBeCloseTo(53.24, 1);
    expect(red[1]).toBeCloseTo(80.09, 1);
    expect(red[2]).toBeCloseTo(67.2, 1);
  });
});

describe('adiacenza e riempimento', () => {
  it('salda i vertici per posizione: ogni lato del cubo ha un vicino', () => {
    const { positions, index } = cube();
    const mesh = buildZoneMesh(positions, index);
    expect(mesh.triangleCount).toBe(12);
    expect(Array.from(mesh.adjacency).every((value) => value >= 0)).toBe(true);
    expect(mesh.areas.reduce((sum, value) => sum + value, 0)).toBeCloseTo(6, 6);
  });

  it('si ferma agli spigoli vivi (oltre 25°)', () => {
    const { positions, index } = cube();
    const mesh = buildZoneMesh(positions, index);
    expect(floodFill(mesh, 0)).toEqual([0, 1]);
    expect(floodFill(mesh, 7)).toEqual([6, 7]);
    expect(floodFill(mesh, 0, { maxAngleDeg: 95 })).toHaveLength(12);
  });

  it('si ferma a un salto di colore ma segue una sfumatura graduale', () => {
    const sharp = grid(8, (x) => (x <= 4 ? RED : BLUE));
    const mesh = buildZoneMesh(sharp.positions, sharp.index, sharp.colors, 3);
    const filled = floodFill(mesh, 0, { toleranceDeltaE: 8 });
    // Colonne 0–3 rosse; la colonna 4 mescola rosso e blu: il salto cade lì.
    expect(filled.length).toBeGreaterThanOrEqual(8 * 4 * 2);
    expect(filled.length).toBeLessThan(8 * 8 * 2);
    expect(floodFill(mesh, 0, { toleranceDeltaE: Infinity })).toHaveLength(128);

    const gradual = grid(8, (x) => [0.1 + 0.05 * x, 0.1, 0.1]);
    const smooth = buildZoneMesh(gradual.positions, gradual.index, gradual.colors, 3);
    expect(floodFill(smooth, 0, { toleranceDeltaE: 8 })).toHaveLength(128);
    expect(floodFill(smooth, 0, { toleranceDeltaE: 0.5 }).length).toBeLessThan(128);
  });

  it('pennello: triangoli connessi entro il raggio', () => {
    const { positions, index } = grid(10, () => RED);
    const mesh = buildZoneMesh(positions, index);
    const seed = (5 * 10 + 5) * 2;
    const touched = brushTriangles(mesh, seed, [5.5, 5.5, 0], 1.6);
    expect(touched).toContain(seed);
    for (const t of touched) {
      const d = Math.hypot(mesh.centroids[t * 3] - 5.5, mesh.centroids[t * 3 + 1] - 5.5);
      expect(t === seed || d <= 1.6).toBe(true);
    }
    expect(touched.length).toBeGreaterThan(8);
    expect(touched.length).toBeLessThan(40);
    expect(brushTriangles(mesh, seed, [5.5, 5.5, 0], 0)).toEqual([]);
  });
});

describe('modifiche delle zone', () => {
  it('dipinge, annulla, scambia, assegna tutto e scarta', () => {
    const editor = new ZoneEditor([0, 0, 0, 0]);
    expect(editor.dirty).toBe(false);
    expect(editor.paint([1, 2], GLOSSY)).toBe(2);
    expect(Array.from(editor.labels)).toEqual([0, 1, 1, 0]);
    expect(editor.dirty).toBe(true);
    expect(editor.paint([1], GLOSSY)).toBe(0);
    expect(editor.undoDepth).toBe(1);

    editor.swap();
    expect(Array.from(editor.labels)).toEqual([1, 0, 0, 1]);
    editor.assignAll(GRIP);
    expect(editor.uniform).toBe(true);
    expect(editor.undo()).toBe(true);
    expect(Array.from(editor.labels)).toEqual([1, 0, 0, 1]);
    expect(editor.undo()).toBe(true);
    expect(editor.undo()).toBe(true);
    expect(Array.from(editor.labels)).toEqual([0, 0, 0, 0]);
    expect(editor.undo()).toBe(false);
    expect(editor.dirty).toBe(false);

    editor.paint([3], GLOSSY);
    editor.discard();
    expect(Array.from(editor.labels)).toEqual([0, 0, 0, 0]);
    expect(editor.undoDepth).toBe(0);
  });

  it('un tratto di pennello è un solo passo annullabile', () => {
    const editor = new ZoneEditor([0, 0, 0, 0, 0]);
    editor.beginStroke();
    editor.paint([0, 1], GLOSSY);
    editor.paint([1, 2], GLOSSY);
    editor.paint([4], GLOSSY);
    editor.endStroke();
    expect(Array.from(editor.labels)).toEqual([1, 1, 1, 0, 1]);
    expect(editor.undoDepth).toBe(1);
    editor.undo();
    expect(Array.from(editor.labels)).toEqual([0, 0, 0, 0, 0]);
  });

  it('proposta applicata e salvataggio', () => {
    const editor = new ZoneEditor([0, 0, 0]);
    editor.replaceAll([1, 0, 1]);
    expect(editor.undoDepth).toBe(1);
    expect(() => editor.replaceAll([1])).toThrow();
    editor.markSaved();
    expect(editor.dirty).toBe(false);
    expect(editor.undoDepth).toBe(0);
    editor.paint([1], GLOSSY);
    editor.discard();
    expect(Array.from(editor.labels)).toEqual([1, 0, 1]);
  });

  it("quote d'area e testo con la virgola decimale", () => {
    expect(zoneFractions([0, 1, 1], [2, 1, 1])).toEqual([0.5, 0.5]);
    expect(zoneFractions([], [])).toEqual([1, 0]);
    expect(describeFractions([0.702, 0.298])).toBe('grip 70,2% · lucido 29,8%');
  });
});

describe('materiali come nell\'export', () => {
  it('media robusta: escluso il 10% più scuro (quantile lineare)', () => {
    const colors = Array.from({ length: 10 }, (_, i) => [i / 10, i / 10, i / 10]);
    // Soglia al quantile 0,1 di 0…0,9 = 0,09: si esclude solo il primo.
    expect(robustMean(colors)![0]).toBeCloseTo(0.5, 6);
    expect(robustMean([[0.2, 0.3, 0.4]])).toEqual([0.2, 0.3, 0.4]);
    expect(robustMean([])).toBeNull();
  });

  it('due zone: grip 0,9 con la sua media, lucido 0,25 con la media × 0,85', () => {
    const { positions, index, colors } = grid(4, (x) => (x <= 2 ? RED : BLUE));
    const labels = Array.from({ length: index.length / 3 }, (_, t) => (Math.floor(t / 2) % 4 >= 2 ? GLOSSY : GRIP));
    void positions;
    const means = zoneMeanColors(index, labels, colors, 3, null);
    const materials = zoneMaterials(labels, means, [0.3, 0.3, 0.3]);
    expect(materials.map((item) => item.name)).toEqual(['grip', 'lucido']);
    expect(materials[0].roughness).toBe(GRIP_ROUGHNESS);
    expect(materials[1].roughness).toBe(GLOSSY_ROUGHNESS);
    expect(materials[0].color).toEqual(means[0]);
    expect(materials[1].color[2]).toBeCloseTo(means[1]![2] * 0.85, 9);
  });

  it('una sola zona: un materiale con il colore medio della presa', () => {
    const glossy = zoneMaterials([1, 1], [null, [0.9, 0.9, 0.9]], [0.4, 0.2, 0.1]);
    expect(glossy).toHaveLength(1);
    expect(glossy[0].name).toBe('lucido');
    expect(glossy[0].color[0]).toBeCloseTo(0.34, 9);
    const grip = zoneMaterials([0, 0], [[0.9, 0.9, 0.9], null], [0.4, 0.2, 0.1]);
    expect(grip).toEqual([{ zone: 0, name: 'grip', color: [0.4, 0.2, 0.1], roughness: 0.9 }]);
  });

  it('vertici ricostruiti esclusi dalla media della zona', () => {
    const means = zoneMeanColors([0, 1, 2], [0], [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.9, 0.9, 0.9], 3, [0, 0, 1]);
    expect(means[0]).toEqual([0.2, 0.2, 0.2]);
    expect(means[1]).toBeNull();
  });

  it('indici raggruppati: prima i grip poi i lucidi, nessun triangolo perso', () => {
    const { index, gripCount } = groupedIndex([0, 1, 2, 3, 4, 5, 6, 7, 8], [1, 0, 1]);
    expect(gripCount).toBe(1);
    expect(Array.from(index)).toEqual([3, 4, 5, 0, 1, 2, 6, 7, 8]);
  });
});

/** GLB minimale con una primitiva indicizzata, indici in un ordine non banale. */
function glb(positions: number[], index: number[]): ArrayBuffer {
  const positionBytes = new Float32Array(positions).buffer;
  const indexBytes = new Uint32Array(index).buffer;
  const binLength = positionBytes.byteLength + indexBytes.byteLength;
  const min = [0, 1, 2].map((axis) => Math.min(...positions.filter((_, i) => i % 3 === axis)));
  const max = [0, 1, 2].map((axis) => Math.max(...positions.filter((_, i) => i % 3 === axis)));
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    buffers: [{ byteLength: binLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positionBytes.byteLength },
      { buffer: 0, byteOffset: positionBytes.byteLength, byteLength: indexBytes.byteLength },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5125, count: index.length, type: 'SCALAR' },
    ],
  };
  let text = JSON.stringify(json);
  while (text.length % 4 !== 0) text += ' ';
  const jsonBytes = new TextEncoder().encode(text);
  const total = 12 + 8 + jsonBytes.length + 8 + binLength;
  const out = new ArrayBuffer(total);
  const view = new DataView(out);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonBytes.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(out, 20, jsonBytes.length).set(jsonBytes);
  const binStart = 20 + jsonBytes.length;
  view.setUint32(binStart, binLength, true);
  view.setUint32(binStart + 4, 0x004e4942, true);
  new Uint8Array(out, binStart + 8, positionBytes.byteLength).set(new Uint8Array(positionBytes));
  new Uint8Array(out, binStart + 8 + positionBytes.byteLength, indexBytes.byteLength).set(new Uint8Array(indexBytes));
  return out;
}

function loaded(mesh: Mesh): LoadedHold {
  const root = new Group();
  root.add(mesh);
  const box = new Box3().setFromObject(root);
  return { root, meshes: [mesh], min: { ...box.min }, max: { ...box.max } };
}

describe('miniatura', () => {
  it("la chiave dell'anteprima cambia con le zone in uso", () => {
    expect(previewKey({ version: 'v1', zones: null })).toBe('v1');
    const zones = { state: 'valid' as const, used: true, glossyFraction: 0.4, source: 'manuale', updatedAt: '2026-12-09T10:00:00Z' };
    expect(previewKey({ version: 'v1', zones })).not.toBe('v1');
    expect(previewKey({ version: 'v1', zones: { ...zones, updatedAt: '2026-12-09T11:00:00Z' } })).not.toBe(previewKey({ version: 'v1', zones }));
    expect(previewKey({ version: 'v1', zones: { ...zones, used: false } })).toBe('v1');
  });
});

describe('modello del visualizzatore e zone', () => {
  it('il caricatore conserva ordine e numero dei triangoli di view.glb: triangolo t = etichetta t', async () => {
    const { positions, index } = cube();
    // Ordine dei triangoli rimescolato, come può uscire da recon.ply.
    const order = [5, 0, 11, 3, 7, 1, 9, 2, 10, 4, 8, 6];
    const scrambled = order.flatMap((t) => index.slice(t * 3, t * 3 + 3));
    const gltf = await new GLTFLoader().parseAsync(glb(positions, scrambled), '');
    const meshes: Mesh[] = [];
    gltf.scene.traverse((object) => {
      if ((object as Mesh).isMesh) meshes.push(object as Mesh);
    });
    expect(meshes).toHaveLength(1);
    const state = zoneData(loaded(meshes[0]))!;
    expect(state.data.triangleCount).toBe(12);
    expect(Array.from(state.index)).toEqual(scrambled);
  });

  it('colore finale con due materiali e modalità zone; poi torna alla geometria originale', () => {
    const { positions, index, colors } = grid(2, (x) => (x === 0 ? RED : BLUE));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    geometry.userData.scanColor = geometry.getAttribute('color');
    const mesh = new Mesh<BufferGeometry, MeshStandardMaterial | MeshStandardMaterial[]>(geometry, new MeshStandardMaterial({ vertexColors: true }));
    const model = loaded(mesh);
    const labels = [0, 0, 1, 1, 0, 0, 1, 1];
    const appearance = appearanceFromInfo({
      enabled: true,
      state: 'valid',
      used: true,
      triangleCount: 8,
      labels,
      materials: [
        { zone: 0, name: 'grip', baseColorLinear: [0.5, 0.1, 0.1], roughness: 0.9 },
        { zone: 1, name: 'lucido', baseColorLinear: [0.1, 0.1, 0.4], roughness: 0.25 },
      ],
    })!;

    applyColorMode(model, 'final', [0.3, 0.3, 0.3], appearance);
    const materials = mesh.material as MeshStandardMaterial[];
    expect(materials.map((item) => item.roughness)).toEqual([0.9, 0.25]);
    expect(materials.every((item) => item.metalness === 0)).toBe(true);
    const grouped = mesh.geometry as BufferGeometry;
    expect(grouped.groups).toEqual([
      { start: 0, count: 12, materialIndex: 0 },
      { start: 12, count: 12, materialIndex: 1 },
    ]);
    expect(grouped.index!.count).toBe(24);

    applyColorMode(model, 'zones', null, appearance);
    expect((mesh.geometry as BufferGeometry).index).toBeNull();
    expect((mesh.geometry as BufferGeometry).getAttribute('position').count).toBe(24);

    applyColorMode(model, 'scan', null, appearance);
    expect(mesh.geometry).toBe(geometry);
    expect((mesh.material as MeshStandardMaterial).vertexColors).toBe(true);

    applyColorMode(model, 'final', [0.3, 0.3, 0.3], null);
    expect(mesh.geometry).toBe(geometry);
    expect((mesh.material as MeshStandardMaterial).roughness).toBe(GRIP_ROUGHNESS);
    expect(appearanceFromInfo({ enabled: false, state: 'valid', used: false, triangleCount: 8, labels, materials: [] })).toBeNull();
  });
});

/**
 * Lingotto chiuso in mm come <code>ZoneTestMeshes.NoisyBandIngot</code> in C#: stessa griglia, stesso rumore
 * deterministico sulla fascia "lucida", stessa base a ventaglio, stesse etichette.
 */
function noisyBandIngot(nx = 25, ny = 13, step = 2, bandFrom = 9, bandTo = 15, noiseMm = 1.5): { positions: Float32Array; index: number[]; labels: number[] } {
  const height = (i: number, j: number) => Math.min(12, 6 * Math.min(Math.min(i, nx - 1 - i), Math.min(j, ny - 1 - j)));
  const noise = (i: number, j: number) => Math.fround(Math.fround((((i * 73 + j * 151) % 17) - 8) / 8) * Math.fround(noiseMm));
  const positions: number[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const h = height(i, j);
      const inBand = i >= bandFrom && i <= bandTo && h > 0;
      positions.push(i * step, j * step, inBand ? Math.max(0.5, Math.fround(h + noise(i, j))) : h);
    }
  }
  const v = (i: number, j: number) => j * nx + i;
  const index: number[] = [];
  const labels: number[] = [];
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const glossy = i >= bandFrom && i + 1 <= bandTo && height(i, j) > 0 && height(i + 1, j) > 0 && height(i, j + 1) > 0 && height(i + 1, j + 1) > 0 ? 1 : 0;
      index.push(v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j), v(i + 1, j + 1), v(i, j + 1));
      labels.push(glossy, glossy);
    }
  }
  const center = positions.length / 3;
  positions.push(((nx - 1) * step) / 2, ((ny - 1) * step) / 2, 0);
  const ring: number[] = [];
  for (let i = 0; i < nx - 1; i++) ring.push(v(i, 0));
  for (let j = 0; j < ny - 1; j++) ring.push(v(nx - 1, j));
  for (let i = nx - 1; i > 0; i--) ring.push(v(i, ny - 1));
  for (let j = ny - 1; j > 0; j--) ring.push(v(0, j));
  for (let k = 0; k < ring.length; k++) {
    index.push(center, ring[(k + 1) % ring.length], ring[k]);
    labels.push(0);
  }
  return { positions: Float32Array.from(positions), index, labels };
}

describe('levigatura della zona lucida', () => {
  it('coincide con ZoneSmoothing in C# (valori di riferimento di ZoneSmoothingTests)', () => {
    const { positions, index, labels } = noisyBandIngot();
    const smoothed = taubinSmooth(positions, index, labels, 7, 1e-3)!;
    let sum = 0;
    for (const value of smoothed) sum += value;
    expect(sum).toBeCloseTo(14380.218246459961, 6);
    const probe = 6 * 25 + 12;
    expect(smoothed[probe * 3]).toBeCloseTo(24, 5);
    expect(smoothed[probe * 3 + 1]).toBeCloseTo(12, 5);
    expect(smoothed[probe * 3 + 2]).toBeCloseTo(12.336573, 5);
    // Intensità forte (solo il passo λ).
    const strong = taubinSmooth(positions, index, labels, 7, 1e-3, true)!;
    let strongSum = 0;
    for (const value of strong) strongSum += value;
    expect(strongSum).toBeCloseTo(14348.953530311584, 6);
    expect(strong[probe * 3 + 2]).toBeCloseTo(12.019338, 5);
  });

  it('liscia la fascia, lascia il grip identico, la base a Z = 0 e i triangoli com’erano', () => {
    const { positions, index, labels } = noisyBandIngot();
    const smoothed = taubinSmooth(positions, index, labels, 10, 1e-3)!;
    const grip = new Set<number>();
    const glossy = new Set<number>();
    labels.forEach((label, t) => {
      for (let k = 0; k < 3; k++) (label === GLOSSY ? glossy : grip).add(index[t * 3 + k]);
    });
    for (const v of grip) {
      for (let c = 0; c < 3; c++) expect(smoothed[v * 3 + c]).toBe(positions[v * 3 + c]);
    }
    // Scarto dal piano Z = 12 sul ripiano della fascia: almeno dimezzato.
    const plateau = [...glossy].filter((v) => !grip.has(v) && v % 25 >= 11 && v % 25 <= 13 && Math.floor(v / 25) >= 3 && Math.floor(v / 25) <= 9);
    const rms = (p: ArrayLike<number>) => Math.sqrt(plateau.reduce((acc, v) => acc + (p[v * 3 + 2] - 12) ** 2, 0) / plateau.length);
    expect(rms(smoothed)).toBeLessThan(rms(positions) * 0.5);
    expect(Math.min(...Array.from({ length: smoothed.length / 3 }, (_, v) => smoothed[v * 3 + 2]))).toBe(0);
    // Deterministica; nessuna levigatura con 0 passate o senza lucido.
    expect(taubinSmooth(positions, index, labels, 10, 1e-3)).toEqual(smoothed);
    expect(taubinSmooth(positions, index, labels, 0, 1e-3)).toBeNull();
    expect(taubinSmooth(positions, index, labels.map(() => 0), 10, 1e-3)).toBeNull();
  });

  it('campo delle passate: intero da 0 a 100, vuoto = 0', () => {
    expect(parseSmoothing('')).toBe(0);
    expect(parseSmoothing(' 25 ')).toBe(25);
    expect(parseSmoothing('100')).toBe(100);
    expect(parseSmoothing('101')).toBeNull();
    expect(parseSmoothing('2,5')).toBeNull();
    expect(parseSmoothing('-1')).toBeNull();
  });

  it('il visualizzatore mostra la forma levigata solo in "Colore finale" e "Zone"', () => {
    const { positions, index, labels } = noisyBandIngot();
    const meters = positions.map((value) => Math.fround(value * 0.001));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(meters, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const mesh = new Mesh<BufferGeometry, MeshStandardMaterial | MeshStandardMaterial[]>(geometry, new MeshStandardMaterial());
    const model = loaded(mesh);
    const materials = [
      { zone: 0 as const, name: 'grip' as const, color: [0.5, 0.4, 0.1] as [number, number, number], roughness: 0.9 },
      { zone: 1 as const, name: 'lucido' as const, color: [0.1, 0.1, 0.4] as [number, number, number], roughness: 0.25 },
    ];
    const expected = smoothedPositions(model, labels, 12)!;
    expect(expected).not.toBeNull();
    const probe = (6 * 25 + 12) * 3 + 2;
    expect(expected[probe]).not.toBe(meters[probe]);

    applyColorMode(model, 'final', null, { labels, materials, smoothing: 12 });
    expect(Array.from((mesh.geometry as BufferGeometry).getAttribute('position').array)).toEqual(Array.from(expected));
    expect((mesh.geometry as BufferGeometry).index!.count).toBe(index.length);

    applyColorMode(model, 'zones', null, { labels, materials, smoothing: 12 });
    const painted = mesh.geometry as BufferGeometry;
    const t = index.findIndex((vertex, k) => k % 3 === 0 && labels[k / 3] === GLOSSY && vertex === 6 * 25 + 12) / 3;
    expect(painted.getAttribute('position').getZ(t * 3)).toBe(expected[probe]);

    // Intensità forte: altra forma, stessa topologia.
    applyColorMode(model, 'final', null, { labels, materials, smoothing: 12, strength: 'forte' });
    const strongShape = Array.from((mesh.geometry as BufferGeometry).getAttribute('position').array);
    expect(strongShape).toEqual(Array.from(smoothedPositions(model, labels, 12, true)!));
    expect(strongShape[probe]).not.toBe(expected[probe]);

    applyColorMode(model, 'scan', null, { labels, materials, smoothing: 12 });
    expect(mesh.geometry).toBe(geometry);
    applyColorMode(model, 'final', null, { labels, materials, smoothing: 0 });
    expect(Array.from((mesh.geometry as BufferGeometry).getAttribute('position').array)).toEqual(Array.from(meters));
  });

  it('appearanceFromInfo e la chiave dell’anteprima portano la levigatura', () => {
    const info = {
      enabled: true,
      state: 'valid' as const,
      used: true,
      triangleCount: 2,
      labels: [0, 1],
      materials: [{ zone: 1 as const, name: 'lucido', baseColorLinear: [0.1, 0.1, 0.4], roughness: 0.25 }],
      glossySmoothingIterations: 8,
    };
    expect(appearanceFromInfo(info)!.smoothing).toBe(8);
    expect(appearanceFromInfo(info)!.strength).toBe('normale');
    expect(appearanceFromInfo({ ...info, glossySmoothingStrength: 'forte' })!.strength).toBe('forte');
    expect(previewKey({ version: 'v1', zones: { state: 'valid', used: true, glossyFraction: 0.4, source: 'manuale', updatedAt: 'x', glossySmoothingIterations: 8, glossySmoothingStrength: 'forte' } })).not.toBe(
      previewKey({ version: 'v1', zones: { state: 'valid', used: true, glossyFraction: 0.4, source: 'manuale', updatedAt: 'x', glossySmoothingIterations: 8 } }),
    );
    expect(appearanceFromInfo({ ...info, glossySmoothingIterations: undefined })!.smoothing).toBe(0);
    const zones = { state: 'valid' as const, used: true, glossyFraction: 0.4, source: 'manuale', updatedAt: '2026-12-10T10:00:00Z' };
    expect(previewKey({ version: 'v1', zones: { ...zones, glossySmoothingIterations: 8 } })).not.toBe(previewKey({ version: 'v1', zones }));
  });
});

describe('lucido dalla zona riempita', () => {
  it('lucido i triangoli sopra la zona resa superficie tesa, base esclusa, isole tolte; i vertici ricostruiti non contano', () => {
    const { positions, index } = noisyBandIngot();
    const mesh = buildZoneMesh(positions, index);
    const vertexCount = positions.length / 3;
    const filled = new Float32Array(vertexCount);
    const reconstructed = new Float32Array(vertexCount).fill(1);
    for (let v = 0; v < vertexCount - 1; v++) {
      const i = v % 25;
      const j = Math.floor(v / 25);
      if (i >= 10 && i <= 14 && j >= 2 && j <= 10 && positions[v * 3 + 2] > 0) filled[v] = 1;
    }
    filled[4 * 25 + 4] = 1; // isola: un solo vertice nel grip
    const labels = labelsFromFilled(positions, index, filled, mesh.adjacency, 1e-3);
    // Stessa regola di "lucido dove manca la scansione", ma sulla proprietà "filled".
    expect(Array.from(labels)).toEqual(Array.from(labelsFromVertexFlags(positions, index, filled, mesh.adjacency, 1e-3)));
    expect(Array.from(labels)).not.toEqual(Array.from(labelsFromReconstructed(positions, index, reconstructed, mesh.adjacency, 1e-3)));
    const triangleCount = index.length / 3;
    const at = (t: number) => [0, 1, 2].map((k) => index[t * 3 + k]);
    for (let t = 0; t < triangleCount; t++) {
      const vertices = at(t);
      if (vertices.every((v) => positions[v * 3 + 2] === 0)) expect(labels[t]).toBe(GRIP);
      if (vertices.some((v) => v === 4 * 25 + 4)) expect(labels[t]).toBe(GRIP);
      const inside = vertices.every((v) => v % 25 >= 11 && v % 25 <= 13 && Math.floor(v / 25) >= 3 && Math.floor(v / 25) <= 9);
      if (inside) expect(labels[t]).toBe(GLOSSY);
    }
    expect(hasFlaggedVertex(filled)).toBe(true);
    expect(hasFlaggedVertex(new Float32Array(4))).toBe(false);
    expect(hasFlaggedVertex(null)).toBe(false);
  });

  it('il visualizzatore legge _FILLED (minuscolo dal caricatore) e lo mostra in "parti ricostruite"; senza attributo resta null', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0.01, 0.01, 0, 0.01, 0, 0.01, 0.01]), 3));
    geometry.setAttribute('_reconstructed', new BufferAttribute(new Float32Array([1, 0, 0]), 1));
    geometry.setAttribute('_filled', new BufferAttribute(new Float32Array([0, 1, 0]), 1));
    geometry.setIndex([0, 1, 2]);
    const scan = new BufferAttribute(new Float32Array(9).fill(0.5), 3);
    geometry.setAttribute('color', scan);
    geometry.userData.scanColor = scan;
    const mesh = new Mesh(geometry, new MeshStandardMaterial());
    const root = new Group();
    root.add(mesh);
    const model: LoadedHold = { root, meshes: [mesh], min: { x: 0, y: 0, z: 0 }, max: { x: 0.01, y: 0.01, z: 0.01 } };
    expect(Array.from(zoneData(model)!.filled!)).toEqual([0, 1, 0]);
    applyColorMode(model, 'reconstructed', null);
    const colors = (mesh.geometry as BufferGeometry).getAttribute('color');
    // Vertice 0 ricostruito (arancio), 1 zona tesa (verde acqua), 2 misurato (grigio).
    expect(colors.getX(0)).toBeCloseTo(0.9);
    expect(colors.getY(1)).toBeCloseTo(0.55);
    expect(colors.getX(1)).toBeCloseTo(0);
    expect(colors.getX(2)).toBeCloseTo(0.55);

    const plain = new BufferGeometry();
    plain.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
    const plainMesh = new Mesh(plain, new MeshStandardMaterial());
    expect(zoneData({ root: new Group(), meshes: [plainMesh], min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 0 } })!.filled).toBeNull();
  });
});

describe('lucido dove manca la scansione', () => {
  it('lucido i triangoli con la maggioranza dei vertici ricostruiti, base esclusa, isole tolte', () => {
    const { positions, index } = noisyBandIngot();
    const mesh = buildZoneMesh(positions, index);
    const vertexCount = positions.length / 3;
    // Ricostruiti: i vertici della fascia sul ripiano, più un vertice isolato nel grip e tutta la base.
    const reconstructed = new Float32Array(vertexCount);
    for (let v = 0; v < vertexCount - 1; v++) {
      const i = v % 25;
      const j = Math.floor(v / 25);
      if (i >= 10 && i <= 14 && j >= 2 && j <= 10) reconstructed[v] = 1;
      if (positions[v * 3 + 2] === 0) reconstructed[v] = 1;
    }
    reconstructed[vertexCount - 1] = 1;
    reconstructed[4 * 25 + 4] = 1; // isola: un solo vertice nel grip
    const labels = labelsFromReconstructed(positions, index, reconstructed, mesh.adjacency, 1e-3);
    const triangleCount = index.length / 3;
    const at = (t: number) => [0, 1, 2].map((k) => index[t * 3 + k]);
    for (let t = 0; t < triangleCount; t++) {
      const vertices = at(t);
      if (vertices.every((v) => positions[v * 3 + 2] === 0)) expect(labels[t]).toBe(GRIP);
      if (vertices.some((v) => v === 4 * 25 + 4)) expect(labels[t]).toBe(GRIP);
      const inside = vertices.every((v) => v % 25 >= 11 && v % 25 <= 13 && Math.floor(v / 25) >= 3 && Math.floor(v / 25) <= 9);
      if (inside) expect(labels[t]).toBe(GLOSSY);
    }
    expect(labels.filter((label) => label === GLOSSY).length).toBeGreaterThan(50);
  });

  it('voto di maggioranza: un triangolo isolato prende l’etichetta dei vicini, i bloccati restano', () => {
    const { positions, index } = grid(4, () => [0.5, 0.5, 0.5]);
    const mesh = buildZoneMesh(positions, index);
    const labels = new Uint8Array(mesh.triangleCount);
    labels[10] = GLOSSY;
    majoritySmooth(labels, mesh.adjacency, 5);
    expect(labels[10]).toBe(GRIP);
    const locked = new Uint8Array(mesh.triangleCount);
    labels[10] = GLOSSY;
    locked[10] = 1;
    majoritySmooth(labels, mesh.adjacency, 5, locked);
    expect(labels[10]).toBe(GLOSSY);
  });

  it('nota della proposta senza separazione ripetuta', () => {
    const refused = { message: 'I colori non formano due insiemi ben separati (separazione 4,28, soglia 5,00).', separation: 4.28, separationThreshold: 5 };
    expect(describeProposal(refused)).toBe(refused.message);
    expect(describeProposal(refused).match(/separazione/g)).toHaveLength(1);
    const other = { message: 'Colore di scansione uniforme: un solo insieme.', separation: 1.234, separationThreshold: 5 };
    expect(describeProposal(other)).toBe('Colore di scansione uniforme: un solo insieme. (separazione 1,23, soglia 5,0)');
  });
});
