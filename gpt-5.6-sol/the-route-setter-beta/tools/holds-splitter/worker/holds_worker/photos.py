"""Foto del pannello: camera, raster della sessione, passaggi tra i riferimenti, lettura delle immagini.

Riferimenti (vedi anche il README, "Foto e riporti dalla foto"):

- **pannello** (mm): il riferimento euclideo della sessione (``panel.json``), X lungo il lato lungo, Y lungo il lato
  corto, Z uscente; il raster ha la cella ``(i, j)`` con centro in ``((i + 0,5)·cella, (j + 0,5)·cella)`` e quota
  ``height[j, i] + S(x, y)``, dove ``S`` è la superficie quadratica del pannello (``panel.json``, ``surface``).
- **presa** (mm): ``raw.ply`` e ``recon.ply``; ``x = X − ox``, ``y = Y − oy``, ``z = Z − S(X, Y)`` con
  ``(ox, oy)`` = ``originPanelMm`` della presa. Non è un movimento rigido: la quota è misurata dalla superficie.
- **foto** (pixel della foto a piena risoluzione, già ruotata secondo l'orientamento EXIF): convenzione OpenCV, il
  centro del pixel in alto a sinistra è ``(0, 0)``, u verso destra, v verso il basso.
- **camera**: ``x_c = R·X + t`` (pannello → camera, mm), ``x' = x_c/z_c``, ``y' = y_c/z_c``,
  ``r² = x'² + y'²``, ``d = 1 + k1·r² + k2·r⁴``, ``u = fx·x'·d + cx``, ``v = fy·y'·d + cy``.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage

PREVIEW_LONG_SIDE = 1600
"""Lato lungo dell'anteprima, pixel."""


@dataclass
class Camera:
    """Camera a foro stenopeico con distorsione radiale (k1, k2), posa pannello → camera in mm."""

    fx: float
    fy: float
    cx: float
    cy: float
    k1: float
    k2: float
    rotation: np.ndarray
    translation: np.ndarray
    width: int
    height: int

    @property
    def K(self) -> np.ndarray:
        return np.array([[self.fx, 0.0, self.cx], [0.0, self.fy, self.cy], [0.0, 0.0, 1.0]])

    @property
    def dist(self) -> np.ndarray:
        return np.array([self.k1, self.k2, 0.0, 0.0, 0.0])

    @property
    def rvec(self) -> np.ndarray:
        return cv2.Rodrigues(np.asarray(self.rotation, dtype=np.float64))[0].reshape(3)

    @property
    def center(self) -> np.ndarray:
        """Centro di proiezione nel riferimento del pannello, mm."""
        return -self.rotation.T @ self.translation

    @staticmethod
    def from_pose(K: np.ndarray, dist: np.ndarray | None, rvec: np.ndarray, tvec: np.ndarray, width: int, height: int) -> "Camera":
        dist = np.zeros(5) if dist is None else np.asarray(dist, dtype=np.float64).ravel()
        dist = np.concatenate([dist, np.zeros(max(0, 2 - len(dist)))])
        rotation = cv2.Rodrigues(np.asarray(rvec, dtype=np.float64).reshape(3, 1))[0]
        return Camera(float(K[0, 0]), float(K[1, 1]), float(K[0, 2]), float(K[1, 2]), float(dist[0]), float(dist[1]),
                      rotation, np.asarray(tvec, dtype=np.float64).reshape(3), int(width), int(height))

    @staticmethod
    def from_json(data: dict) -> "Camera":
        return Camera(float(data["fx"]), float(data["fy"]), float(data["cx"]), float(data["cy"]),
                      float(data.get("k1", 0.0)), float(data.get("k2", 0.0)),
                      np.asarray(data["rotation"], dtype=np.float64).reshape(3, 3),
                      np.asarray(data["translation"], dtype=np.float64).reshape(3),
                      int(data["width"]), int(data["height"]))

    def to_json(self) -> dict:
        return {
            "model": "pinhole-radiale",
            "width": int(self.width),
            "height": int(self.height),
            "fx": round(float(self.fx), 4),
            "fy": round(float(self.fy), 4),
            "cx": round(float(self.cx), 4),
            "cy": round(float(self.cy), 4),
            "k1": round(float(self.k1), 8),
            "k2": round(float(self.k2), 8),
            "rotation": [[round(float(v), 10) for v in row] for row in self.rotation],
            "translation": [round(float(v), 5) for v in self.translation],
            "centerMm": [round(float(v), 3) for v in self.center],
        }

    def scaled(self, factor: float) -> "Camera":
        """Stessa camera per l'immagine ridimensionata di ``factor`` (centri dei pixel: u' = (u + 0,5)·f − 0,5)."""
        return Camera(self.fx * factor, self.fy * factor, (self.cx + 0.5) * factor - 0.5, (self.cy + 0.5) * factor - 0.5,
                      self.k1, self.k2, self.rotation, self.translation,
                      int(round(self.width * factor)), int(round(self.height * factor)))

    def to_camera(self, points: np.ndarray) -> np.ndarray:
        return np.asarray(points, dtype=np.float64) @ self.rotation.T + self.translation

    def project(self, points: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Pixel (u, v) e profondità (z della camera, mm) dei punti del pannello."""
        pc = self.to_camera(points)
        z = pc[:, 2]
        safe = np.where(np.abs(z) > 1e-9, z, 1e-9)
        x, y = pc[:, 0] / safe, pc[:, 1] / safe
        r2 = x * x + y * y
        d = 1.0 + self.k1 * r2 + self.k2 * r2 * r2
        return np.stack([self.fx * x * d + self.cx, self.fy * y * d + self.cy], axis=1), z

    def undistort_normalized(self, uv: np.ndarray) -> np.ndarray:
        """Coordinate normalizzate (x', y') senza distorsione dei pixel indicati."""
        pts = np.asarray(uv, dtype=np.float64).reshape(-1, 1, 2)
        return cv2.undistortPoints(pts, self.K, self.dist).reshape(-1, 2)

    def rays(self, uv: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Origine (centro) e direzioni unitarie nel riferimento del pannello dei raggi dei pixel."""
        xy = self.undistort_normalized(uv)
        directions_camera = np.concatenate([xy, np.ones((len(xy), 1))], axis=1)
        directions = directions_camera @ self.rotation
        directions /= np.linalg.norm(directions, axis=1, keepdims=True)
        return self.center, directions


@dataclass
class PanelFrame:
    """Superficie del pannello e passaggio presa ↔ pannello."""

    surface: np.ndarray

    def surface_at(self, x: np.ndarray, y: np.ndarray) -> np.ndarray:
        s = self.surface
        return s[0] + s[1] * x + s[2] * y + s[3] * x * x + s[4] * x * y + s[5] * y * y

    def surface_gradient(self, x: np.ndarray, y: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        s = self.surface
        return s[1] + 2 * s[3] * x + s[4] * y, s[2] + s[4] * x + 2 * s[5] * y

    def hold_to_panel(self, points: np.ndarray, origin: np.ndarray) -> np.ndarray:
        points = np.asarray(points, dtype=np.float64)
        x = points[:, 0] + origin[0]
        y = points[:, 1] + origin[1]
        return np.stack([x, y, points[:, 2] + self.surface_at(x, y)], axis=1)

    def hold_normals_to_panel(self, normals: np.ndarray, points: np.ndarray, origin: np.ndarray) -> np.ndarray:
        """Normali portate nel pannello con l'inversa trasposta dello jacobiano della mappa presa → pannello."""
        x = points[:, 0] + origin[0]
        y = points[:, 1] + origin[1]
        gx, gy = self.surface_gradient(x, y)
        out = np.asarray(normals, dtype=np.float64).copy()
        out[:, 0] = normals[:, 0] - gx * normals[:, 2]
        out[:, 1] = normals[:, 1] - gy * normals[:, 2]
        length = np.linalg.norm(out, axis=1, keepdims=True)
        return out / np.where(length > 0, length, 1.0)


class SessionRaster:
    """Raster dell'analisi di una sessione (``analysis/``): quote, conteggi, colori, etichette."""

    def __init__(self, session_directory: str | Path):
        analysis = Path(session_directory) / "analysis"
        with open(analysis / "panel.json", encoding="utf-8") as handle:
            panel = json.load(handle)
        self.cell = float(panel["cellMm"])
        self.width = int(panel["rasterWidth"])
        self.height = int(panel["rasterHeight"])
        self.frame = PanelFrame(np.asarray(panel["surface"], dtype=np.float64))
        shape = (self.height, self.width)
        self.height_mm = np.fromfile(analysis / "height.bin", dtype=np.float32).reshape(shape).astype(np.float64)
        self.count = np.fromfile(analysis / "count.bin", dtype=np.int32).reshape(shape)
        self.color = np.fromfile(analysis / "color.bin", dtype=np.uint8).reshape(self.height, self.width, 3)
        labels_path = analysis / "labels.bin"
        self.labels = np.fromfile(labels_path, dtype=np.uint16).reshape(shape) if labels_path.exists() else None
        self.valid = np.isfinite(self.height_mm) & (self.count > 0)
        self._filled: np.ndarray | None = None

    @property
    def filled_height(self) -> np.ndarray:
        """Quote con i buchi riempiti dalla cella con dati più vicina."""
        if self._filled is None:
            missing = ~self.valid
            if missing.all():
                self._filled = np.zeros_like(self.height_mm)
            else:
                index = ndimage.distance_transform_edt(missing, return_distances=False, return_indices=True)
                self._filled = self.height_mm[index[0], index[1]]
        return self._filled

    def cell_points(self, mask: np.ndarray | None = None) -> np.ndarray:
        """Punti 3D del pannello (mm) delle celle con dati (e nella maschera, se indicata)."""
        use = self.valid if mask is None else (self.valid & mask)
        j, i = np.nonzero(use)
        x = (i + 0.5) * self.cell
        y = (j + 0.5) * self.cell
        return np.stack([x, y, self.height_mm[j, i] + self.frame.surface_at(x, y)], axis=1)

    def cell_colors_bgr(self, mask: np.ndarray | None = None) -> np.ndarray:
        use = self.valid if mask is None else (self.valid & mask)
        return self.color[use][:, ::-1].copy()

    def point_at(self, x: np.ndarray, y: np.ndarray, filled: bool = True) -> tuple[np.ndarray, np.ndarray]:
        """Punto 3D del pannello alla posizione (x, y) mm: quota del raster (interpolata bilineare sui centri,
        buchi riempiti se ``filled``). Restituisce i punti e la maschera delle posizioni con dati veri vicini."""
        x = np.asarray(x, dtype=np.float64)
        y = np.asarray(y, dtype=np.float64)
        source = self.filled_height if filled else np.where(self.valid, self.height_mm, np.nan)
        fi = x / self.cell - 0.5
        fj = y / self.cell - 0.5
        h = ndimage.map_coordinates(source, [fj, fi], order=1, mode="nearest")
        i = np.clip(np.round(fi).astype(int), 0, self.width - 1)
        j = np.clip(np.round(fj).astype(int), 0, self.height - 1)
        has_data = self.valid[j, i]
        return np.stack([x, y, h + self.frame.surface_at(x, y)], axis=1), has_data

    def orthophoto_bgr(self) -> np.ndarray:
        """Foto dall'alto (riga 0 = j = H − 1, come ``orthophoto.png``), nero dove non ci sono dati."""
        image = self.color[::-1].copy()
        image[~self.valid[::-1]] = 0
        return image[:, :, ::-1].copy()

    def ortho_to_panel_xy(self, u: np.ndarray, v: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Pixel della foto dall'alto (convenzione OpenCV) → (x, y) mm del pannello."""
        return (np.asarray(u) + 0.5) * self.cell, (self.height - 0.5 - np.asarray(v)) * self.cell


def read_image(path: str | Path, scale: float = 1.0) -> np.ndarray:
    """Immagine BGR a 8 bit, ruotata secondo l'orientamento EXIF (come la mostra il browser), ridotta di ``scale``."""
    data = np.fromfile(str(path), dtype=np.uint8)
    image = cv2.imdecode(data, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError(f"immagine non leggibile: {path}")
    if scale != 1.0:
        image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    return image


def write_jpeg(path: str | Path, image: np.ndarray, quality: int = 88) -> None:
    ok, encoded = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, int(quality)])
    if not ok:
        raise ValueError("codifica JPEG non riuscita")
    temporary = Path(str(path) + ".tmp")
    encoded.tofile(str(temporary))
    temporary.replace(path)


def polygon_mask(polygon: np.ndarray, shape: tuple[int, int], offset: tuple[float, float] = (0.0, 0.0)) -> np.ndarray:
    """Maschera dei pixel (centri) dentro il poligono, nel ritaglio di forma ``shape`` che inizia a ``offset``."""
    mask = np.zeros(shape, dtype=np.uint8)
    points = np.round((np.asarray(polygon, dtype=np.float64) - np.asarray(offset)) * 16).astype(np.int32)
    cv2.fillPoly(mask, [points.reshape(-1, 1, 2)], 1, lineType=cv2.LINE_8, shift=4)
    return mask.astype(bool)


def points_in_polygon(uv: np.ndarray, polygon: np.ndarray) -> np.ndarray:
    """Punti (u, v) dentro il poligono (regola pari-dispari)."""
    polygon = np.asarray(polygon, dtype=np.float64)
    result = np.zeros(len(uv), dtype=bool)
    if len(uv) == 0:
        return result
    x, y = uv[:, 0], uv[:, 1]
    px, py = polygon[:, 0], polygon[:, 1]
    qx, qy = np.roll(px, 1), np.roll(py, 1)
    for ax, ay, bx, by in zip(px, py, qx, qy):
        if ay == by:
            continue
        crosses = (ay > y) != (by > y)
        xcross = (bx - ax) * (y - ay) / (by - ay) + ax
        result ^= crosses & (x < xcross)
    return result


def robust_median_color(pixels_bgr: np.ndarray) -> tuple[np.ndarray, dict]:
    """Colore sRGB (0–255) robusto di un insieme di pixel BGR: si scartano il 20% più scuro (ombre) e il 5% più
    chiaro (alte luci), e i pixel quasi bianchi poco saturi (riflessi); poi la mediana per canale."""
    rgb = np.asarray(pixels_bgr, dtype=np.float64)[:, ::-1]
    if len(rgb) == 0:
        raise ValueError("nessun pixel da campionare")
    luminance = rgb @ np.array([0.299, 0.587, 0.114])
    low, high = np.percentile(luminance, [20, 95])
    keep = (luminance >= low) & (luminance <= high)
    maximum = rgb.max(axis=1)
    saturation = np.where(maximum > 0, (maximum - rgb.min(axis=1)) / np.maximum(maximum, 1e-9), 0)
    keep &= ~((maximum > 240) & (saturation < 0.08))
    if keep.sum() < max(10, 0.1 * len(rgb)):
        keep = np.ones(len(rgb), dtype=bool)
    chosen = rgb[keep]
    median = np.median(chosen, axis=0)
    spread = np.percentile(chosen, 75, axis=0) - np.percentile(chosen, 25, axis=0)
    return median, {
        "pixels": int(len(rgb)),
        "usedPixels": int(keep.sum()),
        "iqrSrgb": [round(float(v), 1) for v in spread],
    }
