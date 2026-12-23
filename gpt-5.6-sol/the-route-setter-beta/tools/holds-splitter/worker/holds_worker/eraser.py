"""Gomma: parti della scansione tolte prima della ricostruzione (scaglie, pezzi di pannello, schegge).

I tratti arrivano da ``params.json`` (chiave ``eraserStrokes``): spezzate di centri in mm nel riferimento della presa
con un raggio. Il volume di un tratto è l'unione delle capsule tra centri consecutivi (una sfera se il centro è uno
solo): un punto è dentro se la sua distanza da almeno un segmento non supera il raggio. È la stessa regola di
``BrushStrokes`` (C#) e di ``web/src/holds/strokes.ts``.

Regole:

* un triangolo della scansione è tolto se almeno un vertice o il baricentro è dentro un tratto (come l'anteprima);
* i pezzi che la cancellazione stacca dalla loro parte (stessa componente prima, separati dopo) sono tolti, tranne il
  più grande: un ponticello cancellato non lascia scaglie volanti. Con un avviso, perché potrebbe essere voluto;
* l'impronta della base si restringe dove la gomma ha tolto la scansione: le celle della base sotto un tratto o sotto un
  punto tolto (in pianta) che non hanno più dati della scansione sopra di sé escono dall'impronta; i pezzi di base
  rimasti isolati e piccoli (meno del 5% del più grande) sono tolti. La stessa esclusione vale per l'impronta della
  zona lucida.

Senza tratti nulla di tutto questo viene eseguito e la ricostruzione resta identica a prima.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from holds_worker import meshutil

ERASED_MARK_MM = 3.0
"""Un vertice della ricostruzione lontano dalla scansione rimasta è "richiusura della gomma" se è entro questa distanza
da un punto tolto."""

LARGE_REMOVAL_RATIO = 0.2
"""Oltre questa quota della superficie scansionata tolta compare l'avviso "parte grande"."""

BASE_DATA_TOLERANCE_MM = 1.0
"""Una cella della base ha "dati sopra" se un punto della scansione rimasta è entro questa distanza in pianta."""

MIN_BASE_PIECE_RATIO = 0.05
"""Pezzi della base rimasti isolati più piccoli di questa frazione del più grande sono tolti."""


@dataclass
class Stroke:
    """Tratto della gomma: centri (n×3, mm) e raggio."""

    id: str
    radius_mm: float
    points: np.ndarray

    @staticmethod
    def from_json(data: dict) -> "Stroke":
        points = np.asarray(data.get("points") or [], dtype=np.float64).reshape(-1, 3)
        return Stroke(id=str(data.get("id", "")), radius_mm=float(data.get("radiusMm", 0.0)), points=points)

    def segments(self) -> list[tuple[np.ndarray, np.ndarray]]:
        """Segmenti tra centri consecutivi; un centro solo dà un segmento degenere (sfera)."""
        if len(self.points) == 1:
            return [(self.points[0], self.points[0])]
        return [(self.points[k], self.points[k + 1]) for k in range(len(self.points) - 1)]


def segment_distance_squared(a: np.ndarray, b: np.ndarray, points: np.ndarray) -> np.ndarray:
    """Quadrato della distanza dei punti dal segmento a–b (stesse operazioni di C# e TypeScript)."""
    ab = b - a
    ap = points - a
    length2 = float(ab @ ab)
    if length2 > 0:
        s = np.clip((ap @ ab) / length2, 0.0, 1.0)
    else:
        s = np.zeros(len(points))
    d = ap - s[:, None] * ab
    return np.einsum("ij,ij->i", d, d)


def points_in_strokes(points: np.ndarray, strokes: list[Stroke], tree: cKDTree | None = None) -> np.ndarray:
    """Vero per i punti (n×3) nel volume di almeno un tratto."""
    inside = np.zeros(len(points), dtype=bool)
    if len(points) == 0 or not strokes:
        return inside
    tree = tree or cKDTree(points)
    for stroke in strokes:
        r = stroke.radius_mm
        for a, b in stroke.segments():
            middle = (a + b) / 2
            reach = float(np.linalg.norm(b - a)) / 2 + r
            candidates = np.asarray(tree.query_ball_point(middle, reach * (1 + 1e-9) + 1e-9), dtype=np.int64)
            if len(candidates) == 0:
                continue
            candidates = candidates[~inside[candidates]]
            if len(candidates) == 0:
                continue
            hit = segment_distance_squared(a, b, points[candidates]) <= r * r
            inside[candidates[hit]] = True
    return inside


def plan_in_strokes(xy: np.ndarray, strokes: list[Stroke]) -> np.ndarray:
    """Vero per i punti in pianta (n×2) sotto un tratto: distanza in pianta da un segmento non oltre il raggio."""
    inside = np.zeros(len(xy), dtype=bool)
    if len(xy) == 0 or not strokes:
        return inside
    tree = cKDTree(xy)
    for stroke in strokes:
        r = stroke.radius_mm
        for a, b in stroke.segments():
            a2, b2 = a[:2], b[:2]
            middle = (a2 + b2) / 2
            reach = float(np.linalg.norm(b2 - a2)) / 2 + r
            candidates = np.asarray(tree.query_ball_point(middle, reach + 1e-9), dtype=np.int64)
            if len(candidates) == 0:
                continue
            hit = segment_distance_squared(a2, b2, xy[candidates]) <= r * r
            inside[candidates[hit]] = True
    return inside


def faces_in_strokes(vertices: np.ndarray, faces: np.ndarray, strokes: list[Stroke]) -> np.ndarray:
    """Triangoli con almeno un vertice o il baricentro nel volume dei tratti."""
    if len(faces) == 0 or not strokes:
        return np.zeros(len(faces), dtype=bool)
    centroids = vertices[faces].mean(axis=1)
    points = np.concatenate([vertices, centroids])
    inside = points_in_strokes(points, strokes)
    vertex_inside = inside[: len(vertices)]
    return inside[len(vertices):] | vertex_inside[faces].any(axis=1)


def _prism_volume(vertices: np.ndarray, faces: np.ndarray) -> float:
    """Volume tra i triangoli e il piano Z = 0 (area in pianta con segno per la quota media): sommato su una superficie
    chiusa è il suo volume; su una parte aperta è il volume "sotto" (positivo se guarda in su)."""
    if len(faces) == 0:
        return 0.0
    a, b, c = vertices[faces[:, 0]], vertices[faces[:, 1]], vertices[faces[:, 2]]
    area_xy = 0.5 * ((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]))
    return float((area_xy * (a[:, 2] + b[:, 2] + c[:, 2]) / 3).sum())


@dataclass
class EraseResult:
    """Esito della cancellazione sulla scansione tagliata."""

    vertices: np.ndarray
    faces: np.ndarray
    colors: np.ndarray | None
    boundary: np.ndarray
    """Per i vertici rimasti: vero se toccavano un triangolo tolto (bordo della cancellazione)."""
    removed_points: np.ndarray
    """Vertici e baricentri dei triangoli tolti (servono a riconoscere la richiusura e l'impronta)."""
    removed_vertices: int = 0
    removed_area_mm2: float = 0.0
    surface_area_mm2: float = 0.0
    removed_prism_mm3: float = 0.0
    detached_pieces: int = 0
    detached_area_mm2: float = 0.0
    warnings: list[str] = field(default_factory=list)

    @property
    def applied(self) -> bool:
        return self.removed_vertices > 0 or len(self.removed_points) > 0


def erase(vertices: np.ndarray, faces: np.ndarray, colors: np.ndarray | None, strokes: list[Stroke]) -> EraseResult:
    """Toglie i triangoli nei tratti e i pezzi che restano staccati dalla loro parte."""
    areas = meshutil.face_areas(vertices, faces)
    total_area = float(areas.sum())
    inside = faces_in_strokes(vertices, faces, strokes)
    removed = inside.copy()
    detached_pieces = 0
    detached_area = 0.0
    if inside.any() and not inside.all():
        before = meshutil.face_components(faces, len(vertices))
        kept_index = np.flatnonzero(~inside)
        after = meshutil.face_components(faces[kept_index], len(vertices))
        piece_area = np.bincount(after, weights=areas[kept_index])
        # Per ogni componente di prima: i pezzi in cui si è divisa; si tiene il più grande.
        piece_owner = np.full(len(piece_area), -1, dtype=np.int64)
        piece_owner[after] = before[kept_index]
        for owner in np.unique(piece_owner[piece_owner >= 0]):
            pieces = np.flatnonzero(piece_owner == owner)
            if len(pieces) <= 1:
                continue
            largest = pieces[np.argmax(piece_area[pieces])]
            for piece in pieces:
                if piece == largest:
                    continue
                detached_pieces += 1
                detached_area += float(piece_area[piece])
                removed[kept_index[after == piece]] = True
    removed_faces = faces[removed]
    removed_points = np.concatenate([vertices[np.unique(removed_faces.ravel())], vertices[removed_faces].mean(axis=1)]) \
        if len(removed_faces) else np.zeros((0, 3))
    kept_faces = faces[~removed]
    touched = np.zeros(len(vertices), dtype=bool)
    touched[removed_faces.ravel()] = True
    used_before = np.zeros(len(vertices), dtype=bool)
    used_before[faces.ravel()] = True
    used_after = np.zeros(len(vertices), dtype=bool)
    used_after[kept_faces.ravel()] = True
    new_vertices, new_faces, new_colors, boundary = meshutil.compact(vertices, kept_faces, colors, touched)
    result = EraseResult(
        vertices=new_vertices, faces=new_faces, colors=new_colors,
        boundary=boundary if boundary is not None else np.zeros(len(new_vertices), dtype=bool),
        removed_points=removed_points,
        removed_vertices=int((used_before & ~used_after).sum()),
        removed_area_mm2=float(areas[removed].sum()),
        surface_area_mm2=total_area,
        removed_prism_mm3=_prism_volume(vertices, removed_faces),
        detached_pieces=detached_pieces,
        detached_area_mm2=detached_area,
    )
    ratio = result.removed_area_mm2 / total_area if total_area > 0 else 0.0
    if ratio > LARGE_REMOVAL_RATIO:
        result.warnings.append(f"la gomma toglie il {ratio * 100:.0f}% della superficie scansionata: controlla che non sia parte della presa")
    if detached_pieces:
        result.warnings.append(
            f"{detached_pieces} {'pezzo rimasto staccato' if detached_pieces == 1 else 'pezzi rimasti staccati'} dopo la gomma "
            f"{'è stato tolto' if detached_pieces == 1 else 'sono stati tolti'} ({detached_area:.0f} mm²)")
    return result


def footprint_exclusion(strokes: list[Stroke], removed_points: np.ndarray, remaining_points: np.ndarray,
                        step: float) -> Callable[[np.ndarray, np.ndarray], np.ndarray]:
    """Celle in pianta da togliere dall'impronta: sotto un tratto o sotto un punto tolto, e senza dati della scansione
    rimasta entro ``BASE_DATA_TOLERANCE_MM`` in pianta. Restituisce una funzione delle coordinate dei centri delle celle."""
    removed_tree = cKDTree(removed_points[:, :2]) if len(removed_points) else None
    remaining_tree = cKDTree(remaining_points[:, :2]) if len(remaining_points) else None
    reach = max(step, 0.5) * 1.5

    def exclude(gx: np.ndarray, gy: np.ndarray) -> np.ndarray:
        xy = np.stack([gx.ravel(), gy.ravel()], axis=1)
        under = plan_in_strokes(xy, strokes)
        if removed_tree is not None:
            distance, _ = removed_tree.query(xy, k=1, distance_upper_bound=reach)
            under |= np.isfinite(distance)
        if remaining_tree is not None and under.any():
            candidates = np.flatnonzero(under)
            distance, _ = remaining_tree.query(xy[candidates], k=1, distance_upper_bound=BASE_DATA_TOLERANCE_MM)
            under[candidates[np.isfinite(distance)]] = False
        return under.reshape(gx.shape)

    return exclude


def drop_small_pieces(mask: np.ndarray) -> np.ndarray:
    """Tiene i pezzi (connessi per lati) di almeno ``MIN_BASE_PIECE_RATIO`` del più grande."""
    labels, count = ndimage.label(mask)
    if count <= 1:
        return mask
    sizes = np.bincount(labels.ravel(), minlength=count + 1)
    sizes[0] = 0
    keep = sizes >= MIN_BASE_PIECE_RATIO * sizes.max()
    keep[0] = False
    return keep[labels]


def erased_vertices(vertices: np.ndarray, remaining_distance: np.ndarray, removed_points: np.ndarray,
                    invented_distance: float) -> np.ndarray:
    """Vertici della ricostruzione che richiudono una parte tolta: lontani dalla scansione rimasta e vicini a un punto
    tolto."""
    if len(removed_points) == 0:
        return np.zeros(len(vertices), dtype=bool)
    candidates = remaining_distance > invented_distance
    result = np.zeros(len(vertices), dtype=bool)
    if candidates.any():
        distance, _ = cKDTree(removed_points).query(vertices[candidates], k=1, distance_upper_bound=ERASED_MARK_MM)
        result[np.flatnonzero(candidates)[np.isfinite(distance)]] = True
    return result
