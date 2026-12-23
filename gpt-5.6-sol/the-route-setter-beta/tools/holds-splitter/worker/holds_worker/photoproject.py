"""Riporti dalla foto sulla mesh ricostruita: triangoli sotto un contorno tracciato su una foto allineata e colore
campionato dalla foto.

La proiezione tiene conto della visibilità: z-buffer dei triangoli della presa (algoritmo del pittore, quota costante
per triangolo, alla scala di lavoro) più gli occlusori del raster della sessione (le altre prese e il pannello, esclusa
la regione della presa allargata del margine, con le pareti verticali delle prese ricostruite a colonne di punti). Un triangolo è sotto il contorno se il suo baricentro proiettato cade
nel poligono, è visibile (non dietro la presa stessa né dietro altro) e non è visto troppo di taglio (coseno tra la
normale e la direzione verso la camera almeno ``min_cos``).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage

from holds_worker import meshutil
from holds_worker.photos import Camera, SessionRaster, points_in_polygon, polygon_mask, read_image, robust_median_color
from holds_worker.plyio import read_ply

WORK_LONG_SIDE = 2400
"""Lato lungo massimo del ritaglio della presa durante la proiezione, pixel."""

DEFAULT_MIN_COS = 0.26
"""Coseno minimo dell'angolo di vista (circa 75°): i triangoli più di taglio sono scartati."""

SELF_DEPTH_TOLERANCE_MM = 1.0
"""Tolleranza di profondità rispetto allo z-buffer della presa."""

OCCLUDER_DEPTH_TOLERANCE_MM = 3.0
"""Tolleranza di profondità rispetto agli occlusori del raster."""

COLOR_MIN_COS = 0.5
"""Coseno minimo dei triangoli usati per campionare il colore (faccia ben esposta alla camera)."""

PADDING_PX = 40
"""Margine del ritaglio attorno alla presa, pixel della foto."""


@dataclass
class HoldGeometry:
    """Mesh della presa nel riferimento della presa e nel riferimento del pannello."""

    vertices: np.ndarray
    faces: np.ndarray
    panel_vertices: np.ndarray
    region_id: int
    origin: np.ndarray

    @staticmethod
    def load(hold_directory: str | Path, raster: SessionRaster, mesh_file: str = "recon.ply") -> "HoldGeometry":
        hold_directory = Path(hold_directory)
        with open(hold_directory / "hold.json", encoding="utf-8") as handle:
            hold = json.load(handle)
        origin = np.asarray(hold.get("originPanelMm", [0, 0, 0])[:2], dtype=np.float64)
        mesh = read_ply(hold_directory / mesh_file)
        panel = raster.frame.hold_to_panel(mesh.vertices, origin)
        return HoldGeometry(mesh.vertices, mesh.faces, panel, int(hold.get("regionId", 0)), origin)


@dataclass
class ViewBuffers:
    """Esito della resa della presa in una foto, alla scala di lavoro."""

    camera: Camera
    """Camera alla scala di lavoro, riferita all'intera foto."""

    scale: float
    x0: int
    y0: int
    ids: np.ndarray
    depth: np.ndarray
    occluder_depth: np.ndarray
    uv: np.ndarray
    """Pixel della foto a piena risoluzione dei vertici."""

    centroid_uv: np.ndarray
    centroid_depth: np.ndarray
    cos: np.ndarray
    visible: np.ndarray
    in_frame: np.ndarray


MAX_WALL_STEPS = 80
"""Punti al più per colonna delle pareti verticali del raster (un punto per cella di dislivello)."""


def _wall_points(raster: SessionRaster, use: np.ndarray) -> np.ndarray:
    """Punti sulle pareti verticali del raster: il raster ha solo la superficie in pianta, ma una presa vista di
    lato nasconde ciò che sta dietro con i suoi fianchi. Per ogni cella più alta di una vicina si aggiungono punti
    lungo la colonna, dalla sua quota fino a quella della vicina più bassa, al passo della cella."""
    valid = raster.valid & use
    heights = np.where(valid, raster.height_mm, np.nan)
    padded = np.pad(heights, 1, mode="edge")
    neighbours = np.stack([padded[:-2, 1:-1], padded[2:, 1:-1], padded[1:-1, :-2], padded[1:-1, 2:]])
    lowest = np.nanmin(np.where(np.isfinite(neighbours), neighbours, np.inf), axis=0)
    drop = np.where(valid & np.isfinite(lowest), heights - lowest, 0.0)
    steps = np.minimum(np.floor(drop / raster.cell).astype(np.int64), MAX_WALL_STEPS)
    j, i = np.nonzero(steps >= 1)
    if len(j) == 0:
        return np.zeros((0, 3))
    counts = steps[j, i]
    jj = np.repeat(j, counts)
    ii = np.repeat(i, counts)
    starts = np.repeat(np.cumsum(counts) - counts, counts)
    level = (np.arange(int(counts.sum())) - starts + 1) * raster.cell
    x = (ii + 0.5) * raster.cell
    y = (jj + 0.5) * raster.cell
    z = raster.height_mm[jj, ii] - level + raster.frame.surface_at(x, y)
    return np.stack([x, y, z], axis=1)


def _occluder_depth(camera: Camera, raster: SessionRaster, region_id: int, x0: int, y0: int, shape: tuple[int, int],
                    margin_cells: int) -> np.ndarray:
    """Profondità minima per pixel degli occlusori del raster (altre prese e pannello), con i buchi tra i punti chiusi."""
    height, width = shape
    if raster.labels is not None and region_id > 0:
        own = raster.labels == region_id
        own = ndimage.binary_dilation(own, iterations=max(1, margin_cells)) if own.any() else own
        use = ~own
    else:
        use = np.ones((raster.height, raster.width), dtype=bool)
    points = np.concatenate([raster.cell_points(use), _wall_points(raster, use)])
    uv, z = camera.project(points)
    ui = np.round(uv[:, 0]).astype(np.int64) - x0
    vi = np.round(uv[:, 1]).astype(np.int64) - y0
    ok = (z > 1) & (ui >= 0) & (vi >= 0) & (ui < width) & (vi < height)
    depth = np.full(shape, np.inf, dtype=np.float32)
    if ok.any():
        np.minimum.at(depth, (vi[ok], ui[ok]), z[ok].astype(np.float32))
        spacing = raster.cell * camera.fx / float(np.median(z[ok]))
        size = int(np.clip(np.ceil(spacing) + 1, 2, 9))
        depth = ndimage.grey_erosion(depth, size=(size, size))
    return depth


def render_hold(camera_full: Camera, geometry: HoldGeometry, raster: SessionRaster | None,
                margin_mm: float = 3.0, max_side: int = WORK_LONG_SIDE) -> ViewBuffers:
    """Rende la presa nella foto: id del triangolo visibile per pixel, z-buffer, occlusori, angolo di vista."""
    uv_full, z_vertices = camera_full.project(geometry.panel_vertices)
    front = z_vertices > 1
    if not front.any():
        raise ValueError("la presa è dietro la camera di questa foto")
    lo = np.floor(uv_full[front].min(axis=0)) - PADDING_PX
    hi = np.ceil(uv_full[front].max(axis=0)) + PADDING_PX
    lo = np.maximum(lo, 0)
    hi = np.minimum(hi, [camera_full.width - 1, camera_full.height - 1])
    if np.any(hi <= lo):
        raise ValueError("la presa è fuori dall'inquadratura di questa foto")
    scale = min(1.0, max_side / float(max(hi - lo)))
    camera = camera_full.scaled(scale)
    x0 = int(np.floor((lo[0] + 0.5) * scale - 0.5))
    y0 = int(np.floor((lo[1] + 0.5) * scale - 0.5))
    x1 = int(np.ceil((hi[0] + 0.5) * scale - 0.5)) + 1
    y1 = int(np.ceil((hi[1] + 0.5) * scale - 0.5)) + 1
    x0, y0 = max(0, x0), max(0, y0)
    width, height = x1 - x0, y1 - y0
    uv, z = camera.project(geometry.panel_vertices)
    faces = geometry.faces
    normals = meshutil.face_normals_raw(geometry.panel_vertices, faces)
    length = np.linalg.norm(normals, axis=1)
    normals = normals / np.where(length > 0, length, 1.0)[:, None]
    centroids = geometry.panel_vertices[faces].mean(axis=1)
    to_camera = camera_full.center[None, :] - centroids
    to_camera /= np.linalg.norm(to_camera, axis=1, keepdims=True)
    cos = np.einsum("ij,ij->i", normals, to_camera)
    triangle_depth = z[faces].mean(axis=1)
    ids = np.full((height, width), -1, dtype=np.int64)
    encoded = np.zeros((height, width, 3), np.uint8)
    depth = np.full((height, width), np.inf, dtype=np.float32)
    points = np.round((uv - [x0, y0]) * 4).astype(np.int32)
    order = np.argsort(-triangle_depth)
    order = order[(cos[order] > 0.0) & np.all(z[faces[order]] > 1, axis=1)]
    for t in order:
        triangle = points[faces[t]]
        value = int(t) + 1
        cv2.fillConvexPoly(encoded, triangle, (value & 255, (value >> 8) & 255, (value >> 16) & 255), lineType=cv2.LINE_8, shift=2)
        cv2.fillConvexPoly(depth, triangle, float(triangle_depth[t]), lineType=cv2.LINE_8, shift=2)
    ids = encoded[:, :, 0].astype(np.int64) + (encoded[:, :, 1].astype(np.int64) << 8) + (encoded[:, :, 2].astype(np.int64) << 16) - 1
    occluders = (_occluder_depth(camera, raster, geometry.region_id, x0, y0, (height, width), int(np.ceil(margin_mm / raster.cell)))
                 if raster is not None else np.full((height, width), np.inf, dtype=np.float32))
    centroid_uv, centroid_depth = camera.project(centroids)
    ci = np.round(centroid_uv[:, 0]).astype(np.int64) - x0
    cj = np.round(centroid_uv[:, 1]).astype(np.int64) - y0
    in_frame = (ci >= 0) & (cj >= 0) & (ci < width) & (cj < height) & (centroid_depth > 1)
    ci, cj = np.clip(ci, 0, width - 1), np.clip(cj, 0, height - 1)
    visible = (in_frame & (cos > 0) & (centroid_depth <= depth[cj, ci] + SELF_DEPTH_TOLERANCE_MM)
               & (centroid_depth <= occluders[cj, ci] + OCCLUDER_DEPTH_TOLERANCE_MM))
    # Pixel occupati da un triangolo coperto da un occlusore: non validi.
    occluded = occluders < depth - OCCLUDER_DEPTH_TOLERANCE_MM
    ids[occluded] = -1
    full_uv = (centroid_uv + 0.5) / scale - 0.5
    return ViewBuffers(camera, scale, x0, y0, ids, depth, occluders, uv_full, full_uv, centroid_depth, cos, visible, in_frame)


def triangles_under_contour(buffers: ViewBuffers, polygon: np.ndarray, min_cos: float = DEFAULT_MIN_COS) -> dict:
    """Triangoli sotto il contorno (pixel della foto a piena risoluzione), visibili e non troppo di taglio."""
    inside = points_in_polygon(buffers.centroid_uv, polygon) & buffers.in_frame
    selected = inside & buffers.visible & (buffers.cos >= min_cos)
    return {
        "selected": selected,
        "inside": int(inside.sum()),
        "hidden": int((inside & ~buffers.visible).sum()),
        "grazing": int((inside & buffers.visible & (buffers.cos < min_cos)).sum()),
    }


def sample_color(image_full: np.ndarray, buffers: ViewBuffers, polygon: np.ndarray, selected: np.ndarray) -> tuple[np.ndarray, dict]:
    """Colore robusto dei pixel della foto dentro il contorno che mostrano triangoli selezionati ben esposti."""
    height, width = buffers.ids.shape
    scale = buffers.scale
    # Ritaglio della foto alla scala di lavoro, allineato ai buffer.
    fx0 = (buffers.x0 + 0.5) / scale - 0.5
    fy0 = (buffers.y0 + 0.5) / scale - 0.5
    fx1 = (buffers.x0 + width - 0.5) / scale + 0.5
    fy1 = (buffers.y0 + height - 0.5) / scale + 0.5
    ix0, iy0 = max(0, int(np.floor(fx0))), max(0, int(np.floor(fy0)))
    ix1, iy1 = min(image_full.shape[1], int(np.ceil(fx1))), min(image_full.shape[0], int(np.ceil(fy1)))
    crop = image_full[iy0:iy1, ix0:ix1]
    matrix = np.array([[scale, 0, (ix0 + 0.5) * scale - 0.5 - buffers.x0], [0, scale, (iy0 + 0.5) * scale - 0.5 - buffers.y0]])
    work = cv2.warpAffine(crop, matrix, (width, height), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)
    good = selected & (buffers.cos >= COLOR_MIN_COS)
    ids = buffers.ids
    shows_good = (ids >= 0) & good[np.clip(ids, 0, None)]
    # Lontano dai bordi dei triangoli scelti (spigoli, confini, ombre portate sul bordo).
    core = cv2.erode(shows_good.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    poly_work = (np.asarray(polygon, dtype=np.float64) + 0.5) * scale - 0.5
    in_polygon = polygon_mask(poly_work, (height, width), (buffers.x0, buffers.y0))
    use = core & in_polygon
    if use.sum() < 50:
        use = shows_good & in_polygon
    if use.sum() < 10:
        use = in_polygon & (ids >= 0) & selected[np.clip(ids, 0, None)]
    if use.sum() == 0:
        raise ValueError("nessun pixel della presa visibile dentro il contorno")
    color, info = robust_median_color(work[use])
    info["wellLitOnly"] = bool((core & in_polygon).sum() >= 50)
    return color, info


def run_transfers(request: dict, report=None) -> dict:
    """Esegue i riporti della richiesta sulla mesh indicata e restituisce triangoli e colori campionati."""
    report = report or (lambda fraction, message: None)
    raster = SessionRaster(request["sessionDirectory"])
    geometry = HoldGeometry.load(request["holdDirectory"], raster, request.get("meshFile", "recon.ply"))
    areas = meshutil.face_areas(geometry.vertices, geometry.faces)
    items = request.get("transfers") or []
    images: dict[str, np.ndarray] = {}
    output = []
    for index, item in enumerate(items):
        report(index / max(1, len(items)), f"Riporto {item.get('id')}")
        warnings: list[str] = []
        entry: dict = {"id": item.get("id")}
        try:
            camera = Camera.from_json(item["camera"])
            polygon = np.asarray(item["contourPx"], dtype=np.float64).reshape(-1, 2)
            buffers = render_hold(camera, geometry, raster)
            min_cos = float(item.get("minCos", DEFAULT_MIN_COS))
            selection = triangles_under_contour(buffers, polygon, min_cos)
            selected = selection["selected"]
            indices = np.nonzero(selected)[0]
            entry.update({
                "ok": True,
                "triangles": [int(t) for t in indices],
                "triangleCount": int(len(indices)),
                "areaMm2": round(float(areas[selected].sum()), 2),
                "insideContour": selection["inside"],
                "hiddenTriangles": selection["hidden"],
                "grazingTriangles": selection["grazing"],
            })
            if len(indices) == 0:
                warnings.append("nessun triangolo visibile della presa sotto il contorno")
            if item.get("sampleColor"):
                path = item.get("photoPath")
                if not path:
                    raise ValueError("percorso della foto mancante per il campionamento del colore")
                if path not in images:
                    images[path] = read_image(path)
                color, info = sample_color(images[path], buffers, polygon, selected)
                entry["color"] = {"srgb": [int(round(float(c))) for c in color], **info}
                if not info["wellLitOnly"]:
                    warnings.append("pochi pixel ben esposti sotto il contorno: colore poco affidabile")
        except (KeyError, ValueError, OSError) as error:
            entry.update({"ok": False, "error": str(error), "triangles": [], "triangleCount": 0})
        entry["warnings"] = warnings
        output.append(entry)
    report(1.0, "Riporti calcolati")
    return {"triangleCount": int(len(geometry.faces)), "transfers": output}
