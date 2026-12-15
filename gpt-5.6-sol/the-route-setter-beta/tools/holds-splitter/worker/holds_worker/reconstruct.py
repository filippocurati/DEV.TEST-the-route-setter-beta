"""Ricostruzione della singola presa (§6.8 del piano).

Da ``raw.ply`` (millimetri, riferimento della presa, pannello a Z = 0) produce una mesh chiusa con base
piatta a Z = 0, ridotta al numero di triangoli richiesto e con i colori di scansione sui vertici.
"""

from __future__ import annotations

import json
import math
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import numpy as np
import pymeshlab
from scipy import ndimage
from scipy.spatial import ConvexHull, cKDTree

from holds_worker import glossyfill, meshutil
from holds_worker.plyio import PlyMesh, read_ply, write_ply

ProgressCallback = Callable[[float, str], None]

RECONSTRUCTED_COLOR_DISTANCE_MM = 1.5
"""Oltre questa distanza dal vertice scansionato più vicino il vertice è "ricostruito" (passo 10)."""

RECONSTRUCTED_AREA_DISTANCE_MM = 1.0
"""Oltre questa distanza dalla superficie scansionata la superficie è considerata inventata."""

BASE_SNAP_MM = 0.02
"""I vertici entro questa quota dalla base vengono portati esattamente a Z = 0."""


class ReconstructionError(RuntimeError):
    """Errore che impedisce di produrre la mesh."""


@dataclass
class Params:
    """Parametri di ``params.json``."""

    cut_height_mm: float = 1.5
    voxel_mm: float = 0.4
    poisson_depth: int | None = None
    target_triangles: int = 20_000
    max_triangles: int = 30_000
    smoothing_iterations: int = 0
    contour: list[np.ndarray] = field(default_factory=list)
    corrections: list[dict] = field(default_factory=list)
    fallback_color_srgb: tuple[int, int, int] = (160, 160, 160)
    glossy_fill: glossyfill.GlossyFillParams = field(default_factory=glossyfill.GlossyFillParams)

    @staticmethod
    def load(path: str | Path) -> "Params":
        """Legge ``params.json``; i campi assenti prendono il valore predefinito."""
        with open(path, encoding="utf-8") as handle:
            data = json.load(handle)
        params = Params()
        params.cut_height_mm = float(data.get("cutHeightMm", params.cut_height_mm))
        params.voxel_mm = float(data.get("voxelMm", params.voxel_mm))
        depth = data.get("poissonDepth")
        params.poisson_depth = None if depth is None else int(depth)
        params.target_triangles = int(data.get("targetTriangles", params.target_triangles))
        params.max_triangles = int(data.get("maxTriangles", params.max_triangles))
        params.smoothing_iterations = int(data.get("smoothingIterations", params.smoothing_iterations))
        params.contour = [np.asarray(polygon, dtype=np.float64).reshape(-1, 2) for polygon in data.get("contour") or [] if len(polygon) >= 3]
        params.corrections = list(data.get("corrections") or [])
        color = data.get("fallbackColorSrgb")
        if color and len(color) == 3:
            params.fallback_color_srgb = tuple(int(c) for c in color)
        params.glossy_fill = glossyfill.GlossyFillParams.from_json(data.get("glossyFill"))
        return params


def srgb_to_linear(values: np.ndarray) -> np.ndarray:
    """sRGB 0–1 in lineare 0–1."""
    values = np.clip(values, 0, 1)
    return np.where(values <= 0.04045, values / 12.92, ((values + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(values: np.ndarray) -> np.ndarray:
    """Lineare 0–1 in sRGB 0–1."""
    values = np.clip(values, 0, 1)
    return np.where(values <= 0.0031308, values * 12.92, 1.055 * values ** (1 / 2.4) - 0.055)


def _base_mask_points(points: np.ndarray, params: Params, step: float) -> np.ndarray:
    """Punti della base: griglia sul piano Z = 0 dentro l'impronta dell'anello più basso della presa,
    limitata al contorno della regione estesa."""
    # Anello più basso: entro 2 mm dal punto scansionato più basso (di norma la quota del taglio).
    ring = points[points[:, 2] < points[:, 2].min() + 2.0]
    if len(ring) < 3:
        ring = points
    xy = ring[:, :2]
    lo = xy.min(axis=0) - 3 * step
    hi = xy.max(axis=0) + 3 * step
    shape = np.ceil((hi - lo) / step).astype(int) + 1
    grid = np.zeros((shape[0], shape[1]), dtype=bool)
    cells = np.floor((xy - lo) / step).astype(int)
    grid[cells[:, 0], cells[:, 1]] = True
    radius = max(1, int(round(1.0 / step)))
    structure = ndimage.generate_binary_structure(2, 1)
    closed = ndimage.binary_closing(grid, structure=structure, iterations=radius)
    filled = ndimage.binary_fill_holes(closed)
    # Una cella in meno sul bordo: la base non deve sporgere oltre l'anello scansionato.
    filled = ndimage.binary_erosion(filled, structure=structure, iterations=1)
    gx, gy = np.meshgrid(lo[0] + (np.arange(shape[0]) + 0.5) * step, lo[1] + (np.arange(shape[1]) + 0.5) * step, indexing="ij")

    # Se l'anello è interrotto da un buco della scansione il riempimento non chiude: si usa l'inviluppo convesso.
    try:
        hull = ConvexHull(xy)
        hull_polygon = xy[hull.vertices]
        hull_area = hull.volume
    except Exception:  # noqa: BLE001 - punti degeneri
        hull_polygon, hull_area = None, 0.0
    if hull_polygon is not None and filled.sum() * step * step < 0.5 * hull_area:
        filled = meshutil.points_in_polygons(gx, gy, [hull_polygon])

    inside = filled
    if params.contour:
        inside = inside & meshutil.points_in_polygons(gx, gy, params.contour)
    base = np.stack([gx[inside], gy[inside], np.zeros(int(inside.sum()))], axis=1)
    return base


def _skirt_points(cloud: np.ndarray, normals: np.ndarray, step: float) -> tuple[np.ndarray, np.ndarray]:
    """Fianco verticale sotto l'anello più basso: i punti entro 1 mm dal più basso vengono ripetuti fino a Z = 0
    con la sola componente orizzontale della normale. Evita che Poisson gonfi la presa nella fascia senza dati
    tra la base e il taglio."""
    low = cloud[:, 2] < cloud[:, 2].min() + 1.0
    ring = cloud[low]
    if len(ring) == 0:
        return np.zeros((0, 3)), np.zeros((0, 3))
    horizontal = normals[low].copy()
    horizontal[:, 2] = 0
    length = np.linalg.norm(horizontal, axis=1)
    radial = ring.copy()
    radial[:, :2] -= ring[:, :2].mean(axis=0)
    radial[:, 2] = 0
    radial_length = np.linalg.norm(radial, axis=1)
    radial_length[radial_length == 0] = 1
    weak = length < 0.3
    horizontal[weak] = radial[weak] / radial_length[weak, None]
    horizontal[~weak] /= length[~weak, None]
    points, point_normals = [], []
    for z in np.arange(step / 2, float(ring[:, 2].max()), step):
        below = ring[:, 2] > z + step / 2
        if not below.any():
            continue
        layer = ring[below].copy()
        layer[:, 2] = z
        points.append(layer)
        point_normals.append(horizontal[below])
    if not points:
        return np.zeros((0, 3)), np.zeros((0, 3))
    return np.concatenate(points), np.concatenate(point_normals)


def _auto_depth(extent_mm: float) -> int:
    """Profondità di Poisson per una risoluzione tra 0,5 e 1 mm, limitata tra 7 e 9."""
    depth = math.ceil(math.log2(max(extent_mm * 1.1, 1.0) / 1.0))
    return int(min(9, max(7, depth)))


def _mesh_from_set(ms: pymeshlab.MeshSet) -> tuple[np.ndarray, np.ndarray]:
    mesh = ms.current_mesh()
    return np.asarray(mesh.vertex_matrix(), dtype=np.float64), np.asarray(mesh.face_matrix(), dtype=np.int64)


def _replace_mesh(ms: pymeshlab.MeshSet, vertices: np.ndarray, faces: np.ndarray, name: str) -> None:
    ms.add_mesh(pymeshlab.Mesh(vertex_matrix=vertices, face_matrix=faces.astype(np.int32)), name)


def _clean(ms: pymeshlab.MeshSet) -> None:
    ms.meshing_remove_null_faces()
    ms.meshing_remove_duplicate_faces()
    ms.meshing_remove_duplicate_vertices()
    ms.meshing_remove_unreferenced_vertices()


def _largest_component(vertices: np.ndarray, faces: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    labels = meshutil.face_components(faces, len(vertices))
    if len(labels) == 0:
        return vertices, faces
    largest = np.bincount(labels).argmax()
    vertices, faces = meshutil.compact(vertices, faces[labels == largest])[:2]
    return vertices, faces


def _snap_base(vertices: np.ndarray, base_mask: np.ndarray | None = None) -> np.ndarray:
    vertices = vertices.copy()
    snap = vertices[:, 2] < BASE_SNAP_MM
    if base_mask is not None:
        snap |= base_mask
    vertices[snap, 2] = 0.0
    return vertices


def reconstruct(raw_path: str | Path, params: Params, output_path: str | Path, metrics_path: str | Path,
                progress: ProgressCallback | None = None) -> dict:
    """Esegue la ricostruzione, scrive ``recon.ply`` e ``metrics.json`` e restituisce le metriche."""
    report = progress or (lambda fraction, message: None)
    timings: dict[str, float] = {}
    started = time.perf_counter()
    last = [started]

    def lap(name: str) -> None:
        now = time.perf_counter()
        timings[name] = round(now - last[0], 3)
        last[0] = now

    warnings: list[str] = []
    report(0.0, "Lettura di raw.ply")
    raw = read_ply(raw_path)
    if len(raw.faces) == 0:
        raise ReconstructionError("raw.ply non contiene triangoli")
    lap("lettura")

    # 1. Taglio alla base.
    report(0.05, f"Taglio sotto {params.cut_height_mm:g} mm")
    keep = raw.vertices[:, 2] >= params.cut_height_mm
    faces = meshutil.keep_faces_with_vertices(raw.faces, keep)
    if len(faces) == 0:
        raise ReconstructionError("nessun triangolo sopra la quota di taglio")
    vertices, faces, colors = meshutil.compact(raw.vertices, faces, raw.colors)

    # 2. Componenti: la più grande e quelle con almeno il 2% della sua area.
    labels = meshutil.face_components(faces, len(vertices))
    areas = meshutil.face_areas(vertices, faces)
    component_area = np.bincount(labels, weights=areas)
    keep_components = component_area >= 0.02 * component_area.max()
    removed_components = int((~keep_components).sum())
    faces = faces[keep_components[labels]]
    vertices, faces, colors = meshutil.compact(vertices, faces, colors)
    lap("taglio e componenti")

    # Bordi aperti della mesh di partenza, escluso l'anello del taglio alla base.
    loops = meshutil.boundary_loops(faces)
    open_loops = []
    for loop in loops:
        near_base = vertices[loop, 2] < params.cut_height_mm + 1.0
        if near_base.mean() >= 0.8:
            continue
        open_loops.append(meshutil.loop_perimeter(vertices, loop))
    lap("bordi aperti")

    # 3. Correzioni "riempi": vertici eliminati entro il raggio indicato.
    for correction in params.corrections:
        if correction.get("mode") != "fill":
            continue
        center = np.asarray(correction.get("center", [0, 0, 0]), dtype=np.float64)
        radius = float(correction.get("radiusMm", 0))
        inside = np.linalg.norm(vertices - center, axis=1) < radius
        faces = meshutil.keep_faces_with_vertices(faces, ~inside)
        vertices, faces, colors = meshutil.compact(vertices, faces, colors)
    if len(faces) == 0:
        raise ReconstructionError("nessun triangolo dopo le correzioni")

    # Superficie scansionata di riferimento: vertici più campioni sui triangoli grandi.
    report(0.15, "Campionamento della superficie scansionata")
    scanned_points, scanned_colors, scanned_normals = meshutil.sample_surface(vertices, faces, colors, spacing=0.5)
    scanned_tree = cKDTree(scanned_points)
    lap("campionamento")

    # 4. Nuvola con normali ridotta a griglia.
    report(0.25, "Nuvola di punti ridotta a griglia")
    cloud, cloud_normals = meshutil.voxel_reduce(scanned_points, scanned_normals, params.voxel_mm)
    base = _base_mask_points(scanned_points, params, params.voxel_mm)

    # 4b. Zona lucida (facoltativa): i punti nella zona poco coperta sono sostituiti dalla superficie tesa.
    glossy = None
    glossy_metrics: dict = {"enabled": False}
    if params.glossy_fill.enabled:
        report(0.3, "Zona lucida: superficie tesa")
        glossy = glossyfill.glossy_fill(vertices, faces, scanned_points, params.glossy_fill, params.voxel_mm,
                                        base_xy=base[:, :2], contour=params.contour)
        if glossy is None:
            glossy_metrics = {"enabled": True, "applied": False, "parameters": params.glossy_fill.to_json()}
        else:
            discard = glossy.to_discard(cloud[:, :2])
            cloud = np.concatenate([cloud[~discard], glossy.points])
            cloud_normals = np.concatenate([cloud_normals[~discard], glossy.normals])
            glossy_metrics = {"enabled": True, **glossy.metrics, "discardedPoints": int(discard.sum())}
        lap("zona lucida")

    # 5. Punti della base, con normale verso −Z.
    if len(base) == 0:
        warnings.append("impronta della base vuota: base ricavata dall'inviluppo dei punti")
    base_normals = np.tile([0.0, 0.0, -1.0], (len(base), 1))
    skirt, skirt_normals = _skirt_points(cloud, cloud_normals, params.voxel_mm)
    points = np.concatenate([cloud, skirt, base])
    normals = np.concatenate([cloud_normals, skirt_normals, base_normals])
    lap("nuvola e base")

    # 6. Poisson schermata.
    extent = float((points.max(axis=0) - points.min(axis=0)).max())
    depth = params.poisson_depth or _auto_depth(extent)
    report(0.35, f"Ricostruzione di Poisson (profondità {depth}, {len(points)} punti)")
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(vertex_matrix=points, v_normals_matrix=normals), "cloud")
    ms.generate_surface_reconstruction_screened_poisson(depth=depth, preclean=True)
    poisson_vertices, poisson_faces = _mesh_from_set(ms)
    lap("poisson")

    # 7. Componente più grande, base a Z = 0, pulizia.
    report(0.55, "Pulizia della superficie")
    poisson_vertices, poisson_faces = _largest_component(poisson_vertices, poisson_faces)
    poisson_vertices[poisson_vertices[:, 2] < 0, 2] = 0.0
    ms = pymeshlab.MeshSet()
    _replace_mesh(ms, poisson_vertices, poisson_faces, "poisson")
    _clean(ms)
    poisson_triangles = ms.current_mesh().face_number()
    lap("pulizia")

    # 8. Decimazione che preserva la topologia.
    report(0.65, f"Riduzione a {params.target_triangles} triangoli")
    if ms.current_mesh().face_number() > params.target_triangles:
        ms.meshing_decimation_quadric_edge_collapse(
            targetfacenum=params.target_triangles, preservetopology=True, preservenormal=True,
            planarquadric=True, qualitythr=0.3, autoclean=True)
    vertices_out, faces_out = _mesh_from_set(ms)
    vertices_out = _snap_base(vertices_out)
    if not meshutil.is_closed_and_consistent(faces_out):
        warnings.append("mesh non chiusa dopo la decimazione: chiusura dei buchi")
        ms = pymeshlab.MeshSet()
        _replace_mesh(ms, vertices_out, faces_out, "decimated")
        ms.meshing_repair_non_manifold_edges()
        ms.meshing_close_holes(maxholesize=1000)
        _clean(ms)
        vertices_out, faces_out = _mesh_from_set(ms)
        vertices_out = _snap_base(vertices_out)
    lap("decimazione")

    # 9. Levigatura: correzioni "liscia" locali e levigatura globale, poi base di nuovo a Z = 0.
    smooth_corrections = [c for c in params.corrections if c.get("mode") == "smooth"]
    if params.smoothing_iterations > 0 or smooth_corrections:
        report(0.75, "Levigatura")
        base_vertices = vertices_out[:, 2] <= 0.0
        ms = pymeshlab.MeshSet()
        _replace_mesh(ms, vertices_out, faces_out, "smoothing")
        for correction in smooth_corrections:
            cx, cy, cz = (float(v) for v in correction.get("center", [0, 0, 0]))
            radius = float(correction.get("radiusMm", 0))
            ms.compute_selection_by_condition_per_vertex(
                condselect=f"(x-({cx}))^2+(y-({cy}))^2+(z-({cz}))^2 < {radius * radius}")
            ms.compute_selection_transfer_vertex_to_face(inclusive=True)
            if ms.current_mesh().selected_face_number() > 0:
                ms.apply_coord_taubin_smoothing(stepsmoothnum=10, selected=True)
            ms.set_selection_none()
        if params.smoothing_iterations > 0:
            ms.apply_coord_taubin_smoothing(stepsmoothnum=params.smoothing_iterations)
        vertices_out, faces_out = _mesh_from_set(ms)
        vertices_out = _snap_base(vertices_out, base_vertices)
    vertices_out[vertices_out[:, 2] < 0, 2] = 0.0
    lap("levigatura")

    # 10. Colori: vertice scansionato più vicino, oppure colore medio se oltre 1,5 mm.
    report(0.85, "Trasferimento dei colori")
    distance, nearest = scanned_tree.query(vertices_out, k=1)
    reconstructed = distance > RECONSTRUCTED_COLOR_DISTANCE_MM
    if scanned_colors is not None:
        transferred = scanned_colors[nearest] / 255.0
    else:
        transferred = np.tile(np.asarray(params.fallback_color_srgb, dtype=np.float64) / 255.0, (len(vertices_out), 1))
        warnings.append("raw.ply senza colori: colore predefinito")
    linear = srgb_to_linear(transferred)
    candidates = linear[~reconstructed]
    if len(candidates) == 0:
        candidates = srgb_to_linear(np.asarray(params.fallback_color_srgb, dtype=np.float64)[None, :] / 255.0)
        warnings.append("nessun vertice con colore di scansione: colore medio predefinito")
    luminance = candidates @ np.array([0.2126, 0.7152, 0.0722])
    threshold = np.quantile(luminance, 0.10) if len(candidates) >= 10 else -1
    mean_linear = candidates[luminance >= threshold].mean(axis=0)
    linear[reconstructed] = mean_linear
    colors_out = np.clip(np.round(linear_to_srgb(linear) * 255), 0, 255).astype(np.uint8)
    lap("colori")

    # 11. Verifiche e metriche.
    report(0.92, "Verifiche")
    face_area = meshutil.face_areas(vertices_out, faces_out)
    centroids = vertices_out[faces_out].mean(axis=1)
    surface_faces = centroids[:, 2] >= params.cut_height_mm
    face_distance, _ = scanned_tree.query(centroids[surface_faces], k=1)
    surface_area = float(face_area[surface_faces].sum())
    invented = float(face_area[surface_faces][face_distance > RECONSTRUCTED_AREA_DISTANCE_MM].sum())
    reconstructed_ratio = invented / surface_area if surface_area > 0 else 1.0

    closed = meshutil.is_closed_and_consistent(faces_out)
    volume = meshutil.signed_volume(vertices_out, faces_out)
    min_z = float(vertices_out[:, 2].min())
    bounds_min = vertices_out.min(axis=0)
    bounds_max = vertices_out.max(axis=0)
    footprint_ok = True
    contour_bounds = None
    if params.contour:
        all_points = np.concatenate(params.contour)
        contour_bounds = (all_points.min(axis=0), all_points.max(axis=0))
        footprint_ok = bool(np.all(bounds_min[:2] >= contour_bounds[0] - 2.0) and np.all(bounds_max[:2] <= contour_bounds[1] + 2.0))
    checks = {
        "closedAndConsistent": bool(closed),
        "positiveVolume": bool(volume > 0),
        "minZIsZero": bool(abs(min_z) <= 0.001),
        "triangleCountWithinMax": bool(len(faces_out) <= params.max_triangles),
        "footprintInsideContour": footprint_ok,
    }
    failed = [name for name, ok in checks.items() if not ok]

    extra = {"reconstructed": reconstructed.astype(np.uint8)}
    if params.glossy_fill.enabled:
        filled = glossy.filled_vertices(vertices_out) if glossy is not None else np.zeros(len(vertices_out), dtype=bool)
        extra["filled"] = filled.astype(np.uint8)
        glossy_metrics["filledVertexRatio"] = round(float(filled.mean()), 5)
        # Superficie della zona riempita (triangoli con almeno 2 vertici "filled") e superficie inventata fuori da essa,
        # entrambe rispetto alla superficie sopra il taglio come reconstructedAreaRatio: lo stato automatico della presa
        # usa la seconda, perché la superficie tesa è voluta.
        filled_faces = filled[faces_out].sum(axis=1) >= 2
        surface_filled = filled_faces[surface_faces]
        invented_faces = face_distance > RECONSTRUCTED_AREA_DISTANCE_MM
        surface_face_area = face_area[surface_faces]
        if surface_area > 0:
            glossy_metrics["filledSurfaceAreaRatio"] = round(float(surface_face_area[surface_filled].sum()) / surface_area, 5)
            glossy_metrics["reconstructedAreaRatioOutsideFill"] = round(
                float(surface_face_area[invented_faces & ~surface_filled].sum()) / surface_area, 5)
        else:
            glossy_metrics["filledSurfaceAreaRatio"] = 0.0
            glossy_metrics["reconstructedAreaRatioOutsideFill"] = round(reconstructed_ratio, 5)
        if glossy is not None and glossy.zone.any():
            # Scostamento della mesh finale dalla superficie tesa, sui vertici della zona.
            i, j, _ = glossy.cells(vertices_out[filled, :2])
            deviation = vertices_out[filled, 2] - glossy.height[i, j]
            glossy_metrics["meshDeviationMm"] = {
                "rms": round(float(np.sqrt(np.mean(deviation ** 2))), 4) if len(deviation) else 0.0,
                "max": round(float(np.abs(deviation).max()), 4) if len(deviation) else 0.0,
            }
    write_ply(output_path, PlyMesh(vertices_out, faces_out, colors_out, extra),
              comment="Holds Splitter: presa ricostruita, mm nel riferimento della presa")
    lap("scrittura")

    metrics = {
        "schemaVersion": 1,
        "checksPassed": not failed,
        "checks": checks,
        "failedChecks": failed,
        "reconstructedAreaRatio": round(reconstructed_ratio, 5),
        "reconstructedVertexRatio": round(float(reconstructed.mean()), 5),
        "openBoundaries": {
            "count": len(open_loops),
            "maxPerimeterMm": round(max(open_loops), 3) if open_loops else 0.0,
        },
        "boundsMm": {
            "min": [round(float(v), 4) for v in bounds_min],
            "max": [round(float(v), 4) for v in bounds_max],
            "size": [round(float(v), 4) for v in bounds_max - bounds_min],
        },
        "contourBoundsMm": None if contour_bounds is None else {
            "min": [round(float(v), 4) for v in contour_bounds[0]],
            "max": [round(float(v), 4) for v in contour_bounds[1]],
        },
        "volumeMm3": round(volume, 3),
        "minZMm": round(min_z, 6),
        "triangles": int(len(faces_out)),
        "vertices": int(len(vertices_out)),
        "meanColorLinear": [round(float(c), 5) for c in mean_linear],
        "meanColorSrgb": [int(round(float(c) * 255)) for c in linear_to_srgb(mean_linear)],
        "poissonDepth": int(depth),
        "poissonTriangles": int(poisson_triangles),
        "pointCloud": {"surfacePoints": int(len(cloud)), "skirtPoints": int(len(skirt)), "basePoints": int(len(base))},
        "input": {
            "rawVertices": int(len(raw.vertices)),
            "rawTriangles": int(len(raw.faces)),
            "trianglesAfterCut": int(len(faces)),
            "removedSmallComponents": removed_components,
        },
        "parameters": {
            "cutHeightMm": params.cut_height_mm,
            "voxelMm": params.voxel_mm,
            "targetTriangles": params.target_triangles,
            "maxTriangles": params.max_triangles,
            "smoothingIterations": params.smoothing_iterations,
            "corrections": params.corrections,
        },
        "glossyFill": glossy_metrics,
        "timingsSeconds": {**timings, "totale": round(time.perf_counter() - started, 3)},
        "peakMemoryMb": peak_memory_mb(),
        "warnings": warnings,
    }
    write_metrics(metrics_path, metrics)
    report(1.0, "Ricostruzione completata" if not failed else "Mesh scritta, verifiche fallite: " + ", ".join(failed))
    return metrics


def peak_memory_mb() -> float | None:
    """Memoria di picco del processo corrente, in MB (Windows: PeakWorkingSetSize; altrove ru_maxrss)."""
    try:
        if sys.platform == "win32":
            import ctypes
            from ctypes import wintypes

            class Counters(ctypes.Structure):
                _fields_ = [
                    ("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD),
                    ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                    ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                    ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t),
                ]

            counters = Counters()
            counters.cb = ctypes.sizeof(Counters)
            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel32.GetCurrentProcess.restype = wintypes.HANDLE
            psapi = ctypes.WinDLL("psapi", use_last_error=True)
            psapi.GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(Counters), wintypes.DWORD]
            if psapi.GetProcessMemoryInfo(kernel32.GetCurrentProcess(), ctypes.byref(counters), counters.cb):
                return round(counters.PeakWorkingSetSize / (1024 * 1024), 1)
            return None
        import resource

        return round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1)
    except Exception:  # noqa: BLE001 - misura facoltativa
        return None


def write_metrics(path: str | Path, metrics: dict) -> None:
    """Scrive ``metrics.json`` in modo atomico."""
    temporary = Path(str(path) + ".tmp")
    with open(temporary, "w", encoding="utf-8") as handle:
        json.dump(metrics, handle, ensure_ascii=False, indent=2)
    temporary.replace(path)
