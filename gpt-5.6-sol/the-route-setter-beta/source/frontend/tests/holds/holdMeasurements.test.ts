import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { dimensionLayouts } from '../../src/catalog/measurementGuides';
import { formatMillimeters, measureHold } from '../../src/holds/holdMeasurements';
import { normalizeForPreview } from '../../src/holds/holdResources';

describe('misure della presa', () => {
  it('misura il GLB in millimetri e la centratura non le altera', () => {
    const root = new Group();
    // Presa 120 × 80 × 45 mm con il retro sul piano z = 0, spostata come un pivot reale.
    root.add(new Mesh(new BoxGeometry(0.12, 0.08, 0.045).translate(0.3, 0.1, 0.0225), new MeshBasicMaterial()));
    const before = measureHold(root);
    expect(before.widthMm).toBeCloseTo(120, 3);
    expect(before.heightMm).toBeCloseTo(80, 3);
    expect(before.depthMm).toBeCloseTo(45, 3);
    normalizeForPreview(root);
    expect(measureHold(root)).toEqual(before);
  });

  it('formatta le misure in italiano', () => {
    expect(formatMillimeters(45.04)).toBe('45,0 mm');
    expect(formatMillimeters(120.4)).toBe('120 mm');
    expect(formatMillimeters(12345.6)).toBe('12.346 mm');
  });

  it('dispone le quote lungo i tre assi, fuori dal modello', () => {
    const size = new Vector3(0.12, 0.08, 0.045);
    const layouts = dimensionLayouts(size);
    expect(layouts.map((layout) => layout.axis)).toEqual(['x', 'y', 'z']);
    for (const layout of layouts) {
      const [from, to] = layout.line;
      const span = to.clone().sub(from);
      const axis = layout.axis;
      // La linea e parallela al proprio asse e lunga quanto la misura.
      expect(Math.abs(span[axis])).toBeCloseTo(size[axis], 9);
      for (const other of (['x', 'y', 'z'] as const).filter((candidate) => candidate !== axis)) {
        expect(span[other]).toBeCloseTo(0, 9);
      }
      // L'etichetta sta a meta quota.
      expect(layout.label.distanceTo(from.clone().add(to).multiplyScalar(0.5))).toBeCloseTo(0, 9);
      expect(layout.extensions).toHaveLength(2);
    }
    // La larghezza sta sotto il bordo inferiore, l'altezza a destra del bordo destro.
    expect(layouts[0].line[0].y).toBeLessThan(-size.y / 2);
    expect(layouts[1].line[0].x).toBeGreaterThan(size.x / 2);
  });
});
