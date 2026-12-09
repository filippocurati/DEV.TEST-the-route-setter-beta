import { describe, expect, it } from 'vitest';
import {
  BufferGeometry, Float32BufferAttribute, Group, InterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshBasicMaterial,
} from 'three';
import { createWallTriMesh } from '../../src/scene/wallTriMesh';

describe('wall TriMesh', () => {
  it('estrae vertici e indici applicando la trasformazione mondo', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([
      0, 0, 0,
      1, 0, 0,
      0, 1, 0,
    ], 3));
    geometry.setIndex([0, 1, 2]);
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    mesh.position.set(2, 3, 4);
    const root = new Group();
    root.add(mesh);

    const triMesh = createWallTriMesh(root);

    expect(Array.from(triMesh.vertices)).toEqual([2, 3, 4, 3, 3, 4, 2, 4, 4]);
    expect(Array.from(triMesh.indices)).toEqual([0, 1, 2]);
  });

  it('genera indici sequenziali per geometrie non indicizzate', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([
      0, 0, 0,
      1, 0, 0,
      0, 1, 0,
    ], 3));
    const root = new Group();
    root.add(new Mesh(geometry, new MeshBasicMaterial()));

    const triMesh = createWallTriMesh(root);

    expect(Array.from(triMesh.indices)).toEqual([0, 1, 2]);
  });

  it('rifiuta una parete priva di triangoli', () => {
    expect(() => createWallTriMesh(new Group())).toThrow(
      'La parete non contiene geometrie triangolari utilizzabili.',
    );
  });

  it('legge anche le posizioni interleaved dei GLB con buffer condivisi', () => {
    // Layout posizione + normale nello stesso buffer, come negli export con vertex buffer intercalati.
    const buffer = new InterleavedBuffer(new Float32Array([
      0, 0, 0, 0, 0, 1,
      1, 0, 0, 0, 0, 1,
      0, 1, 0, 0, 0, 1,
    ]), 6);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0));
    geometry.setAttribute('normal', new InterleavedBufferAttribute(buffer, 3, 3));
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    mesh.position.set(0, 0, 5);
    const root = new Group();
    root.add(mesh);

    const triMesh = createWallTriMesh(root);

    expect(Array.from(triMesh.vertices)).toEqual([0, 0, 5, 1, 0, 5, 0, 1, 5]);
    expect(Array.from(triMesh.indices)).toEqual([0, 1, 2]);
  });
});
