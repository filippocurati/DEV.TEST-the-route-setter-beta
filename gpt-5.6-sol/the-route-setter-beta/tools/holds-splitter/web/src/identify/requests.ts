import type { PointMm, RegionParameters, ScaleSide } from '../api/types';

/** Corpo di <code>POST /api/sessions/{id}/regions/ops</code> (§6.6). */
export type RegionOperationBody =
  | { op: 'merge'; ids: number[] }
  | { op: 'split'; id: number; points: PointMm[] }
  | { op: 'delete'; id: number }
  | { op: 'add'; points: PointMm[]; targetId?: number }
  | { op: 'recompute'; parameters: RegionParameters };

/** Corpo di <code>POST /api/sessions/{id}/panel</code> (§6.2, §6.3). */
export interface PanelCorrectionBody {
  corners?: PointMm[];
  scaleMeasure?: { a: PointMm; b: PointMm; distanceMm: number };
  resetCorners?: boolean;
  resetScale?: boolean;
  scaleFrom?: ScaleSide;
}

/** Esito della costruzione di una richiesta: il corpo, oppure il motivo per cui non si può inviare. */
export type Built<T> = { ok: true; body: T } | { ok: false; error: string };

const fail = <T>(error: string): Built<T> => ({ ok: false, error });

/** Punti finiti, senza duplicati consecutivi (doppio clic) e con le coordinate arrotondate al centesimo di mm. */
export function cleanPoints(points: readonly PointMm[], closed = false): PointMm[] {
  const result: PointMm[] = [];
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      continue;
    }
    const rounded = { x: Math.round(point.x * 100) / 100, y: Math.round(point.y * 100) / 100 };
    const last = result[result.length - 1];
    if (last && Math.hypot(last.x - rounded.x, last.y - rounded.y) < 0.01) {
      continue;
    }
    result.push(rounded);
  }
  if (closed && result.length > 1) {
    const first = result[0];
    const last = result[result.length - 1];
    if (Math.hypot(last.x - first.x, last.y - first.y) < 0.01) {
      result.pop();
    }
  }
  return result;
}

/** Unisci: almeno due regioni distinte. */
export function mergeRequest(ids: Iterable<number>): Built<RegionOperationBody> {
  const unique = [...new Set(ids)].sort((a, b) => a - b);
  return unique.length < 2 ? fail('Seleziona almeno due regioni da unire.') : { ok: true, body: { op: 'merge', ids: unique } };
}

/** Dividi una regione con una spezzata di almeno due punti. */
export function splitRequest(id: number | null, polyline: readonly PointMm[]): Built<RegionOperationBody> {
  if (id === null) {
    return fail('Seleziona una sola regione da dividere.');
  }
  const points = cleanPoints(polyline);
  return points.length < 2 ? fail('Disegna una spezzata di almeno due punti.') : { ok: true, body: { op: 'split', id, points } };
}

/** Elimina una regione. */
export function deleteRequest(id: number | null): Built<RegionOperationBody> {
  return id === null ? fail('Seleziona la regione da eliminare.') : { ok: true, body: { op: 'delete', id } };
}

/** Aggiungi un poligono come regione nuova o come estensione della regione indicata. */
export function addRequest(polygon: readonly PointMm[], targetId: number | null): Built<RegionOperationBody> {
  const points = cleanPoints(polygon, true);
  if (points.length < 3) {
    return fail('Disegna un poligono di almeno tre vertici.');
  }
  if (polygonArea(points) < 1e-6) {
    return fail('Il poligono ha area nulla.');
  }
  return { ok: true, body: targetId === null ? { op: 'add', points } : { op: 'add', points, targetId } };
}

/** Ricalcola con nuovi parametri (annulla le modifiche manuali: l'interfaccia chiede conferma prima). */
export function recomputeRequest(parameters: RegionParameters): Built<RegionOperationBody> {
  const { minHeightMm, minAreaMm2, openingMm } = parameters;
  if (!(minHeightMm > 0) || !(minAreaMm2 > 0) || !(openingMm >= 0) || openingMm > 50) {
    return fail('Parametri non validi: sporgenza e area minime positive, apertura tra 0 e 50 mm.');
  }
  return { ok: true, body: { op: 'recompute', parameters: { minHeightMm, minAreaMm2, openingMm } } };
}

/** Correzione del rettangolo: quattro angoli distinti che racchiudono un'area. */
export function cornersRequest(corners: readonly PointMm[]): Built<PanelCorrectionBody> {
  const points = cleanPoints(corners, true);
  if (points.length !== 4) {
    return fail('Indica i quattro angoli del pannello.');
  }
  const ordered = orderAroundCenter(points);
  if (polygonArea(ordered) < 100) {
    return fail('I quattro angoli racchiudono un\'area troppo piccola.');
  }
  return { ok: true, body: { corners: ordered } };
}

/** Misura di scala: due punti distinti e la loro distanza reale in mm. */
export function scaleMeasureRequest(a: PointMm | null, b: PointMm | null, distanceMm: number): Built<PanelCorrectionBody> {
  if (!a || !b) {
    return fail('Indica i due punti della misura.');
  }
  if (Math.hypot(a.x - b.x, a.y - b.y) < 1) {
    return fail('I due punti sono troppo vicini.');
  }
  if (!(distanceMm > 0) || !Number.isFinite(distanceMm)) {
    return fail('Indica la distanza reale in millimetri.');
  }
  return { ok: true, body: { scaleMeasure: { a, b, distanceMm } } };
}

/** Area (positiva) di un poligono. */
export function polygonArea(points: readonly PointMm[]): number {
  let twice = 0;
  for (let k = 0; k < points.length; k++) {
    const p = points[k];
    const q = points[(k + 1) % points.length];
    twice += p.x * q.y - q.x * p.y;
  }
  return Math.abs(twice) / 2;
}

/** Punti ordinati in senso antiorario attorno al baricentro. */
export function orderAroundCenter(points: readonly PointMm[]): PointMm[] {
  const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  return [...points].sort((p, q) => Math.atan2(p.y - cy, p.x - cx) - Math.atan2(q.y - cy, q.x - cx));
}
