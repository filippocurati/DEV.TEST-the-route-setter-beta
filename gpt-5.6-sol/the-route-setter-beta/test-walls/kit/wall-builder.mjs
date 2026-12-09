// Costruisce il GLB di una parete di test da una descrizione dichiarativa.
//
// Convenzioni (verificate sul codice dell'app):
//  - metri, Y verso l'alto, pavimento a y=0, la parete guarda verso +Z (la camera iniziale sta su +Z);
//  - superfici a spessore zero, un solo strato di triangoli con winding CCW visto dall'arrampicatore;
//  - un unico GLB: pannelli, fianchi e volumi sono primitive dello stesso mesh.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeGlb } from './glb.mjs';
import {
  add, sub, scale, dot, cross, length, normalize, lerp, degToRad, radToDeg, roundVec, round, createRng, hexToLinear,
} from './util.mjs';

const PALETTE = ['#8d99a6', '#a3927c', '#7f9c8a', '#9a86a8', '#a88b86', '#86a0a8', '#a8a386', '#8f8fb0'];
const VOLUME_PALETTE = ['#d9773c', '#3c9bd9', '#d9c03c', '#5fbf6a', '#c45fbf', '#d95757'];

/**
 * Crea una faccia piana (3 o 4 vertici, CCW visti dall'esterno) con helper di campionamento.
 * Quad: a=basso-sx, b=basso-dx, c=alto-dx, d=alto-sx.
 */
export function makeFace({ id, kind, owner, vertices, color }) {
  const [a, b, c, d] = vertices;
  const quad = vertices.length === 4;
  const normal = normalize(quad ? cross(sub(c, a), sub(d, b)) : cross(sub(b, a), sub(c, a)));
  const center = scale(vertices.reduce(add, [0, 0, 0]), 1 / vertices.length);
  const area = quad
    ? length(cross(sub(b, a), sub(c, a))) / 2 + length(cross(sub(c, a), sub(d, a))) / 2
    : length(cross(sub(b, a), sub(c, a))) / 2;
  /** Punto 3D per (u,v) in [0,1]: u lungo a->b, v lungo a->d (quad) o a->c (triangolo, ripiegato). */
  const point = (u, v) => {
    if (quad) return add(lerp(a, b, u), scale(sub(lerp(d, c, u), lerp(a, b, u)), v));
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    return add(a, add(scale(sub(b, a), u), scale(sub(c, a), v)));
  };
  const face = {
    id, kind, owner, color, vertices, normal, center, area,
    /** Gradi rispetto alla verticale: >0 strapiombo, <0 appoggio, 90 tetto, -90 piano orizzontale. */
    tiltDeg: round(radToDeg(Math.asin(Math.max(-1, Math.min(1, -normal[1])))), 2),
    width: length(sub(b, a)),
    height: length(sub(quad ? d : c, a)),
    point,
    /**
     * Campiona `count` punti sulla superficie. `margin` (0..0.45) tiene i punti lontani dai bordi.
     * @returns {Array<{point:number[], normal:number[], u:number, v:number, faceId:string}>}
     */
    sample(count, { margin = 0.15, seed = 1 } = {}) {
      const rng = createRng(`${id}:${seed}`);
      return Array.from({ length: count }, () => {
        const u = rng.next();
        const v = rng.next();
        let p;
        if (quad) p = point(margin + u * (1 - 2 * margin), margin + v * (1 - 2 * margin));
        else p = lerp(center, point(u, v), 1 - 2 * margin);
        return { point: p, normal, u: round(u, 3), v: round(v, 3), faceId: id };
      });
    },
    /** Punto alla posizione (u,v) con la normale, nel formato usato da user-sim. */
    at(u = 0.5, v = 0.5) {
      const p = quad ? point(u, v) : (u === 0.5 && v === 0.5 ? center : point(u, v));
      return { point: p, normal, u, v, faceId: id };
    },
  };
  return face;
}

/**
 * Costruisce parete + metadati.
 *
 * spec = {
 *   name, maxEdge = 1 (suddivisione dei quad, 0 = nessuna), doubleSided = true, centerX = true,
 *   columns: [{ id, width, turn = 0, offset = [0,0,0], color, fill, bands: [{ height, tilt = 0, id, color }] }],
 *   panels:  [{ id, vertices: [[x,y,z] x3|x4], color }],
 *   volumes: [{ id, type: 'pyramid'|'prism'|'wedge'|'dome'|'box', on: '<id pannello>', u = .5, v = .5,
 *               size: [w, h, d], rotation = 0, color, sides, apex: [x,y], ridge, segments, rings }],
 * }
 *
 * Colonne: affiancate da sinistra a destra. `turn` (gradi) e l'angolo in pianta rispetto alla colonna
 * precedente: >0 = diedro concavo (la parete viene verso l'arrampicatore), <0 = spigolo convesso.
 * Bande: impilate dal basso; `height` e la lunghezza lungo la superficie, `tilt` i gradi rispetto alla
 * verticale (>0 strapiombo, <0 appoggio, 90 = tetto). Id pannello = `<colonna>/<indice banda>` o `band.id`.
 * `fill`: chiude con "fianchi" lo scalino fra due colonne complanari in pianta con tilt diversi
 * (default: true se turn = 0 e stesso numero di bande).
 *
 * @returns {{name:string, faces:object[], face:(id:string)=>object, facesOf:(owner:string)=>object[],
 *            triangles:Float64Array, bounds:object, model:object, warnings:string[]}}
 */
export function buildWall(spec) {
  const faces = [];
  const warnings = [];
  const edges = []; // per colonna: { left: [punti], right: [punti], heading, normal, turn }
  let cursor = [0, 0, 0];
  let angle = 0;
  (spec.columns ?? []).forEach((column, columnIndex) => {
    angle += degToRad(column.turn ?? 0);
    const heading = [Math.cos(angle), 0, Math.sin(angle)];
    const outward = [-Math.sin(angle), 0, Math.cos(angle)];
    let left = add(cursor, column.offset ?? [0, 0, 0]);
    const start = left;
    const edge = { left: [left], right: [add(left, scale(heading, column.width))], heading, outward, column };
    column.bands.forEach((band, bandIndex) => {
      const tilt = degToRad(band.tilt ?? 0);
      const up = add(scale([0, 1, 0], Math.cos(tilt)), scale(outward, Math.sin(tilt)));
      const nextLeft = add(left, scale(up, band.height));
      const right = add(left, scale(heading, column.width));
      const nextRight = add(nextLeft, scale(heading, column.width));
      faces.push(makeFace({
        id: band.id ?? `${column.id}/${bandIndex}`,
        kind: 'panel',
        owner: column.id,
        vertices: [left, right, nextRight, nextLeft],
        color: band.color ?? column.color ?? PALETTE[(columnIndex * 3 + bandIndex) % PALETTE.length],
      }));
      edge.left.push(nextLeft);
      edge.right.push(nextRight);
      left = nextLeft;
    });
    edges.push(edge);
    cursor = add(start, scale(heading, column.width));
  });

  // Fianchi fra colonne adiacenti complanari in pianta.
  for (let i = 1; i < edges.length; i += 1) {
    const previous = edges[i - 1];
    const current = edges[i];
    const sameCount = previous.right.length === current.left.length;
    const wanted = current.column.fill ?? ((current.column.turn ?? 0) === 0 && sameCount);
    if (!wanted) continue;
    if (!sameCount) { warnings.push(`fill ${previous.column.id}|${current.column.id}: numero di bande diverso, fianco non generato`); continue; }
    for (let k = 0; k + 1 < previous.right.length; k += 1) {
      const quad = [previous.right[k], current.left[k], current.left[k + 1], previous.right[k + 1]];
      const points = quad.filter((p, index) => quad.findIndex((q) => length(sub(p, q)) < 1e-4) === index);
      if (points.length < 3) continue;
      // Il fianco guarda verso la colonna che resta piu indietro.
      const ahead = dot(sub(add(current.left[k], current.left[k + 1]), add(previous.right[k], previous.right[k + 1])), previous.outward);
      const face = makeFace({ id: `${previous.column.id}|${current.column.id}/${k}`, kind: 'filler', owner: `${previous.column.id}|${current.column.id}`, vertices: points, color: '#6f6f6f' });
      const wantedNormal = scale(previous.heading, ahead > 0 ? -1 : 1);
      faces.push(dot(face.normal, wantedNormal) >= 0 ? face : makeFace({ ...face, vertices: [...points].reverse() }));
    }
  }

  (spec.panels ?? []).forEach((panel, index) => {
    if (panel.vertices.length !== 3 && panel.vertices.length !== 4) throw new Error(`Pannello ${panel.id}: servono 3 o 4 vertici.`);
    faces.push(makeFace({ id: panel.id, kind: 'panel', owner: panel.id, vertices: panel.vertices, color: panel.color ?? PALETTE[(index + 5) % PALETTE.length] }));
  });

  (spec.volumes ?? []).forEach((volume, volumeIndex) => {
    const host = faces.find((face) => face.id === volume.on);
    if (!host) throw new Error(`Volume ${volume.id}: pannello "${volume.on}" inesistente.`);
    const origin = host.point(volume.u ?? 0.5, volume.v ?? 0.5);
    const rotation = degToRad(volume.rotation ?? 0);
    const baseX = normalize(sub(host.vertices[1], host.vertices[0]));
    const baseY = cross(host.normal, baseX);
    const axisX = add(scale(baseX, Math.cos(rotation)), scale(baseY, Math.sin(rotation)));
    const axisY = cross(host.normal, axisX);
    const toWorld = ([x, y, z]) => add(origin, add(add(scale(axisX, x), scale(axisY, y)), scale(host.normal, z)));
    volumePolygons(volume).forEach((polygon, faceIndex) => {
      faces.push(makeFace({
        id: `${volume.id}/${faceIndex}`,
        kind: 'volume-face',
        owner: volume.id,
        vertices: polygon.map(toWorld),
        color: volume.color ?? VOLUME_PALETTE[volumeIndex % VOLUME_PALETTE.length],
      }));
    });
  });

  if (faces.length === 0) throw new Error('La parete non contiene superfici.');
  const ids = new Set();
  faces.forEach((face) => { if (ids.has(face.id)) throw new Error(`Id faccia duplicato: ${face.id}`); ids.add(face.id); });

  if (spec.centerX ?? true) {
    const xs = faces.flatMap((face) => face.vertices.map((vertex) => vertex[0]));
    const shift = [-(Math.min(...xs) + Math.max(...xs)) / 2, 0, 0];
    faces.forEach((face, index) => { faces[index] = makeFace({ ...face, vertices: face.vertices.map((vertex) => add(vertex, shift)) }); });
  }

  const maxEdge = spec.maxEdge ?? 1;
  const triangles = [];
  const primitives = faces.map((face) => {
    const positions = [];
    const indices = [];
    if (face.vertices.length === 4 && face.kind !== 'volume-face' && maxEdge > 0) {
      const nu = Math.max(1, Math.ceil(face.width / maxEdge));
      const nv = Math.max(1, Math.ceil(face.height / maxEdge));
      for (let j = 0; j <= nv; j += 1) for (let i = 0; i <= nu; i += 1) positions.push(...face.point(i / nu, j / nv));
      for (let j = 0; j < nv; j += 1) for (let i = 0; i < nu; i += 1) {
        const p = j * (nu + 1) + i;
        indices.push(p, p + 1, p + nu + 2, p, p + nu + 2, p + nu + 1);
      }
    } else {
      face.vertices.forEach((vertex) => positions.push(...vertex));
      indices.push(0, 1, 2);
      if (face.vertices.length === 4) indices.push(0, 2, 3);
    }
    for (const index of indices) triangles.push(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]);
    const normals = [];
    for (let i = 0; i < positions.length; i += 3) normals.push(...face.normal);
    return { name: face.id, positions, normals, indices, color: hexToLinear(face.color), doubleSided: spec.doubleSided ?? true };
  });

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < triangles.length; i += 1) { min[i % 3] = Math.min(min[i % 3], triangles[i]); max[i % 3] = Math.max(max[i % 3], triangles[i]); }
  const bounds = { min, max, size: max.map((value, i) => value - min[i]), center: min.map((value, i) => (value + max[i]) / 2) };
  // L'app cerca il "punto frontale" con un raggio lungo -Z dal centro del bounding box; se li non c'e superficie
  // ripiega sul centro del fronte del bounding box (`findFrontReference` in wallScene.ts) e l'avvio prosegue.
  if (!rayHitsAlongZ(triangles, bounds.center[0], bounds.center[1])) {
    warnings.push('INFO: nessuna superficie davanti al centro (x,y) del bounding box: l\'app usera come riferimento frontale il centro del fronte del bounding box (ripiego; usato per lo spawn solo quando il centro dello schermo non inquadra la parete).');
  }

  return {
    name: spec.name ?? 'wall',
    spec,
    faces,
    face: (id) => { const found = faces.find((face) => face.id === id); if (!found) throw new Error(`Faccia "${id}" inesistente.`); return found; },
    facesOf: (owner) => faces.filter((face) => face.owner === owner),
    triangles: Float64Array.from(triangles),
    bounds,
    warnings,
    model: { primitives, meshes: [{ name: spec.name ?? 'wall', primitives: primitives.map((_, i) => i) }], nodes: [{ name: 'MainWall', mesh: 0 }] },
  };
}

/** Costruisce la parete e scrive `<root>/main-wall/wall.glb` + `<root>/wall-meta.json`. */
export function writeWall(root, spec) {
  const wall = buildWall(spec);
  mkdirSync(join(root, 'main-wall'), { recursive: true });
  const bytes = writeGlb(join(root, 'main-wall', 'wall.glb'), wall.model);
  writeFileSync(join(root, 'wall-meta.json'), `${JSON.stringify({
    name: wall.name,
    glb: 'main-wall/wall.glb',
    glbBytes: bytes,
    triangleCount: wall.triangles.length / 9,
    bounds: { min: roundVec(wall.bounds.min), max: roundVec(wall.bounds.max), size: roundVec(wall.bounds.size), center: roundVec(wall.bounds.center) },
    warnings: wall.warnings,
    spec,
    faces: wall.faces.map((face) => ({
      id: face.id, kind: face.kind, owner: face.owner, color: face.color, tiltDeg: face.tiltDeg,
      area: round(face.area, 3), center: roundVec(face.center), normal: roundVec(face.normal),
      vertices: face.vertices.map((vertex) => roundVec(vertex, 5)),
    })),
  }, null, 2)}\n`);
  return wall;
}

/** Ricarica i metadati (con le funzioni di campionamento) di una parete gia generata. */
export function loadWall(root) {
  const meta = JSON.parse(readFileSync(join(root, 'wall-meta.json'), 'utf8'));
  return buildWall(meta.spec);
}

/** Poligoni locali (x,y sul pannello, z lungo la normale) di un volume, CCW visti dall'esterno. */
function volumePolygons(volume) {
  const [w, h, d] = volume.size;
  const polygons = [];
  if (volume.type === 'pyramid') {
    const sides = volume.sides ?? 4;
    const [ax, ay] = volume.apex ?? [0, 0];
    const base = sides === 4
      ? [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]]
      : Array.from({ length: sides }, (_, i) => {
        const theta = -Math.PI / 2 + (2 * Math.PI * i) / sides;
        return [(w / 2) * Math.cos(theta), (h / 2) * Math.sin(theta), 0];
      });
    base.forEach((point, i) => polygons.push([point, base[(i + 1) % sides], [ax, ay, d]]));
  } else if (volume.type === 'prism') {
    const r = volume.ridge ?? 0;
    const [a0, b0, t0] = [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [r, -h / 2, d]];
    const [a1, b1, t1] = [[-w / 2, h / 2, 0], [w / 2, h / 2, 0], [r, h / 2, d]];
    polygons.push([b0, b1, t1, t0], [a1, a0, t0, t1], [a0, b0, t0], [b1, a1, t1]);
  } else if (volume.type === 'wedge') {
    const [a0, b0, a1, b1] = [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [-w / 2, h / 2, 0], [w / 2, h / 2, 0]];
    const [ta, tb] = [[-w / 2, h / 2, d], [w / 2, h / 2, d]];
    polygons.push([a0, b0, tb, ta], [b1, a1, ta, tb], [a1, a0, ta], [b0, b1, tb]);
  } else if (volume.type === 'box') {
    const corner = (sx, sy, z) => [(sx * w) / 2, (sy * h) / 2, z];
    polygons.push(
      [corner(-1, -1, d), corner(1, -1, d), corner(1, 1, d), corner(-1, 1, d)],
      [corner(-1, -1, 0), corner(1, -1, 0), corner(1, -1, d), corner(-1, -1, d)],
      [corner(1, -1, 0), corner(1, 1, 0), corner(1, 1, d), corner(1, -1, d)],
      [corner(1, 1, 0), corner(-1, 1, 0), corner(-1, 1, d), corner(1, 1, d)],
      [corner(-1, 1, 0), corner(-1, -1, 0), corner(-1, -1, d), corner(-1, 1, d)],
    );
  } else if (volume.type === 'dome') {
    const segments = volume.segments ?? 8;
    const rings = volume.rings ?? 3;
    const at = (ring, segment) => {
      const phi = (Math.PI / 2) * (ring / rings);
      const theta = (2 * Math.PI * segment) / segments;
      return [(w / 2) * Math.cos(phi) * Math.cos(theta), (h / 2) * Math.cos(phi) * Math.sin(theta), d * Math.sin(phi)];
    };
    for (let ring = 0; ring < rings; ring += 1) for (let segment = 0; segment < segments; segment += 1) {
      if (ring === rings - 1) polygons.push([at(ring, segment), at(ring, segment + 1), [0, 0, d]]);
      else polygons.push([at(ring, segment), at(ring, segment + 1), at(ring + 1, segment + 1), at(ring + 1, segment)]);
    }
  } else {
    throw new Error(`Volume ${volume.id}: tipo "${volume.type}" sconosciuto.`);
  }
  return polygons;
}

function rayHitsAlongZ(triangles, x, y) {
  for (let i = 0; i < triangles.length; i += 9) {
    const sign = (ax, ay, bx, by) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const d1 = sign(triangles[i], triangles[i + 1], triangles[i + 3], triangles[i + 4]);
    const d2 = sign(triangles[i + 3], triangles[i + 4], triangles[i + 6], triangles[i + 7]);
    const d3 = sign(triangles[i + 6], triangles[i + 7], triangles[i], triangles[i + 1]);
    const area = Math.abs(d1 + d2 + d3);
    if (area > 1e-9 && ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0))) return true;
  }
  return false;
}
