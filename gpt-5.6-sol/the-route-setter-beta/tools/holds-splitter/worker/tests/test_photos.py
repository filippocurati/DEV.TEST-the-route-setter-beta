"""Test delle foto e dei riporti dalla foto su scene sintetiche generate in memoria (nessuna foto reale): camera,
EXIF, allineamento (foto resa da una posa nota), proiezione con visibilità, colore, piano robusto e forme dalla foto
nella ricostruzione."""

from __future__ import annotations

import json
import struct
from pathlib import Path

import cv2
import numpy as np
import pytest

from holds_worker import photoshape
from holds_worker.exif import focal_length_pixels, read_exif
from holds_worker.photoalign import align_photos
from holds_worker.photoproject import run_transfers
from holds_worker.photos import Camera, robust_median_color
from holds_worker.plyio import PlyMesh, read_ply, write_ply

import test_glossyfill as glossy_scene


# --------------------------------------------------------------------------------------------------------------------
# Strumenti comuni


def look_at(center, target, f: float, width: int, height: int, k1: float = 0.0) -> Camera:
    """Camera in ``center`` (pannello, mm) che guarda ``target``; in alto nella foto c'è +Y del pannello."""
    center = np.asarray(center, dtype=np.float64)
    z = np.asarray(target, dtype=np.float64) - center
    z /= np.linalg.norm(z)
    x = np.cross([0.0, -1.0, 0.0], z)
    x /= np.linalg.norm(x)
    y = np.cross(z, x)
    rotation = np.stack([x, y, z])
    return Camera(f, f, (width - 1) / 2, (height - 1) / 2, k1, 0.0, rotation, -rotation @ center, width, height)


def write_session(folder: Path, height: np.ndarray, color_rgb: np.ndarray, cell: float = 1.0,
                  labels: np.ndarray | None = None, surface=(0, 0, 0, 0, 0, 0)) -> Path:
    """Cartella di sessione minima per il worker: ``analysis/panel.json`` e i file binari del raster."""
    analysis = folder / "analysis"
    analysis.mkdir(parents=True)
    rows, cols = height.shape
    (analysis / "panel.json").write_text(json.dumps({
        "cellMm": cell, "rasterWidth": cols, "rasterHeight": rows, "surface": list(surface),
    }), encoding="utf-8")
    height.astype(np.float32).tofile(analysis / "height.bin")
    np.ones((rows, cols), np.int32).tofile(analysis / "count.bin")
    color_rgb.astype(np.uint8).tofile(analysis / "color.bin")
    if labels is not None:
        labels.astype(np.uint16).tofile(analysis / "labels.bin")
    return folder


def textured_panel(rows: int, cols: int, seed: int = 7) -> np.ndarray:
    """Tessitura colorata con dettagli a più scale (macchie, cerchi, rettangoli), per i punti caratteristici."""
    rng = np.random.default_rng(seed)
    base = np.stack([cv2.GaussianBlur(rng.uniform(0, 255, (rows, cols)).astype(np.float32), (0, 0), 6) for _ in range(3)], axis=2)
    base = (base - base.min()) / (np.ptp(base) + 1e-9) * 150 + 50
    image = base.astype(np.uint8).copy()
    for _ in range(int(rows * cols / 400)):
        c = tuple(int(v) for v in rng.integers(0, 256, 3))
        center = (int(rng.integers(0, cols)), int(rng.integers(0, rows)))
        if rng.random() < 0.6:
            cv2.circle(image, center, int(rng.integers(2, 9)), c, -1, lineType=cv2.LINE_AA)
        else:
            size = rng.integers(3, 12, 2)
            cv2.rectangle(image, center, (center[0] + int(size[0]), center[1] + int(size[1])), c, -1)
    return image


def render_raster_photo(camera: Camera, height: np.ndarray, color_rgb: np.ndarray, cell: float, supersample: int = 3) -> np.ndarray:
    """Foto (BGR) del raster vista dalla camera: punti sottocampionati proiettati con z-buffer, il più vicino vince."""
    rows, cols = height.shape
    big_color = cv2.resize(color_rgb, (cols * supersample, rows * supersample), interpolation=cv2.INTER_LINEAR)
    big_height = cv2.resize(height.astype(np.float32), (cols * supersample, rows * supersample), interpolation=cv2.INTER_NEAREST)
    # Riga 0 del raster (e delle immagini ingrandite) = j = 0 = Y basso.
    j, i = np.mgrid[0:rows * supersample, 0:cols * supersample]
    x = (i.ravel() + 0.5) * cell / supersample
    y = (j.ravel() + 0.5) * cell / supersample
    points = np.stack([x, y, big_height.ravel()], axis=1)
    colors = big_color.reshape(-1, 3)
    uv, depth = camera.project(points)
    u = np.round(uv[:, 0]).astype(np.int64)
    v = np.round(uv[:, 1]).astype(np.int64)
    ok = (depth > 1) & (u >= 0) & (v >= 0) & (u < camera.width) & (v < camera.height)
    order = np.argsort(-depth[ok])
    image = np.full((camera.height, camera.width, 3), 30, np.uint8)
    image[v[ok][order], u[ok][order]] = colors[ok][order]
    image = cv2.GaussianBlur(image, (3, 3), 0.7)
    return image[:, :, ::-1].copy()


# --------------------------------------------------------------------------------------------------------------------
# Camera ed EXIF


def test_camera_json_projection_and_rays_are_consistent() -> None:
    camera = look_at([100, -200, 500], [120, 80, 0], 1800, 2000, 1500, k1=-0.02)
    again = Camera.from_json(json.loads(json.dumps(camera.to_json())))
    points = np.array([[120, 80, 0], [60, 40, 15], [200, 150, 30]], dtype=np.float64)
    uv, depth = camera.project(points)
    uv2, _ = again.project(points)
    assert np.allclose(uv, uv2, atol=1e-3)
    # Raggi: dal pixel si ritrova il punto alla sua profondità.
    origin, directions = camera.rays(uv)
    along = directions @ camera.rotation[2]
    back = origin[None, :] + (depth / along)[:, None] * directions
    assert np.allclose(back, points, atol=1e-3)
    # Camera ridotta: stessi punti, coordinate dei centri dei pixel scalate.
    half = camera.scaled(0.5)
    uv_half, _ = half.project(points)
    assert np.allclose(uv_half, (uv + 0.5) * 0.5 - 0.5, atol=1e-6)


def _jpeg_with_exif() -> bytes:
    """JPEG minimo (solo intestazione) con un blocco EXIF: marca, focale 24 mm, 250 pixel/mm, 6000 × 4000."""
    entries0 = []
    data0 = b""
    # IFD0 a 8: 2 voci (Make, puntatore EXIF) + prossimo IFD; dati dopo.
    ifd0_size = 2 + 2 * 12 + 4
    make = b"Prova\x00"
    make_offset = 8 + ifd0_size
    exif_offset = make_offset + len(make)
    entries0.append(struct.pack("<HHII", 0x010F, 2, len(make), make_offset))
    entries0.append(struct.pack("<HHII", 0x8769, 4, 1, exif_offset))
    ifd0 = struct.pack("<H", 2) + b"".join(entries0) + struct.pack("<I", 0)
    data0 = make
    exif_entries = 5
    exif_size = 2 + exif_entries * 12 + 4
    rational_offset = exif_offset + exif_size
    entries = [
        struct.pack("<HHII", 0x920A, 5, 1, rational_offset),
        struct.pack("<HHII", 0xA20E, 5, 1, rational_offset + 8),
        struct.pack("<HHIHH", 0xA210, 3, 1, 4, 0),
        struct.pack("<HHII", 0xA002, 4, 1, 6000),
        struct.pack("<HHII", 0xA003, 4, 1, 4000),
    ]
    exif_ifd = struct.pack("<H", exif_entries) + b"".join(entries) + struct.pack("<I", 0)
    rationals = struct.pack("<II", 24, 1) + struct.pack("<II", 250, 1)
    tiff = b"II*\x00" + struct.pack("<I", 8) + ifd0 + data0 + exif_ifd + rationals
    payload = b"Exif\x00\x00" + tiff
    return b"\xff\xd8" + b"\xff\xe1" + struct.pack(">H", len(payload) + 2) + payload + b"\xff\xd9"


def test_exif_focal_length_in_pixels(tmp_path: Path) -> None:
    path = tmp_path / "exif.jpg"
    path.write_bytes(_jpeg_with_exif())
    exif = read_exif(path)
    assert exif["make"] == "Prova"
    assert exif["focalLengthMm"] == pytest.approx(24.0)
    focal, source = focal_length_pixels(exif, 3000, 2000)  # foto ridotta a metà rispetto al sensore
    assert focal == pytest.approx(24 * 250 * 0.5)
    assert "sensore" in source
    assert read_exif(tmp_path / "manca.jpg") == {}
    assert focal_length_pixels({}, 100, 100)[0] is None


def test_robust_color_ignores_highlights_and_shadows() -> None:
    rng = np.random.default_rng(1)
    body = np.clip(rng.normal([40, 60, 200], 6, (800, 3)), 0, 255)  # BGR: rosso
    highlights = np.full((120, 3), 252.0)
    shadows = np.full((150, 3), 10.0)
    color, info = robust_median_color(np.concatenate([body, highlights, shadows]))
    assert np.allclose(color, [200, 60, 40], atol=6)
    assert info["usedPixels"] < info["pixels"]


# --------------------------------------------------------------------------------------------------------------------
# Allineamento


@pytest.fixture(scope="module")
def aligned_scene(tmp_path_factory: pytest.TempPathFactory) -> dict:
    folder = tmp_path_factory.mktemp("allineamento")
    rows, cols, cell = 240, 360, 1.0
    color = textured_panel(rows, cols)
    height = np.zeros((rows, cols), np.float32)
    height[60:110, 80:150] = 12.0   # due rilievi: la scena non è del tutto piana
    height[150:200, 230:300] = 18.0
    session = write_session(folder / "sessione", height, color, cell)
    truth = look_at([170, 30, 620], [185, 125, 0], 1500, 1600, 1200)
    photo = folder / "foto.png"
    cv2.imwrite(str(photo), render_raster_photo(truth, height, color, cell))
    return {"session": session, "truth": truth, "photo": photo, "height": height}


def _pixel_error(camera: Camera, truth: Camera, height: np.ndarray) -> np.ndarray:
    rng = np.random.default_rng(3)
    x = rng.uniform(20, 340, 300)
    y = rng.uniform(20, 220, 300)
    z = height[np.clip(y.astype(int), 0, 239), np.clip(x.astype(int), 0, 359)]
    points = np.stack([x, y, z], axis=1)
    return np.linalg.norm(camera.project(points)[0] - truth.project(points)[0], axis=1)


def test_automatic_alignment_recovers_known_pose(aligned_scene: dict) -> None:
    truth = aligned_scene["truth"]
    request = {"sessionDirectory": str(aligned_scene["session"]), "photos": [
        {"id": "p1", "path": str(aligned_scene["photo"]), "width": 1600, "height": 1200, "mode": "auto", "focalPx": 1500.0, "group": "g"},
    ]}
    result = align_photos(request)
    photo = result["photos"][0]
    assert photo["status"] == "allineata", photo["message"]
    camera = Camera.from_json(photo["camera"])
    assert np.linalg.norm(camera.center - truth.center) < 6.0
    errors = _pixel_error(camera, truth, aligned_scene["height"])
    assert np.median(errors) < 1.0
    assert photo["quality"]["errorMm"] < 0.5
    assert photo["quality"]["correspondences"] >= 25


def test_manual_alignment_from_points(aligned_scene: dict) -> None:
    truth = aligned_scene["truth"]
    targets = np.array([[60, 40], [300, 40], [300, 200], [60, 200], [180, 120], [120, 170]], dtype=np.float64)
    z = aligned_scene["height"][targets[:, 1].astype(int), targets[:, 0].astype(int)]
    uv, _ = truth.project(np.column_stack([targets, z]))
    rng = np.random.default_rng(5)
    uv += rng.normal(0, 1.0, uv.shape)  # clic imprecisi di un pixel
    request = {"sessionDirectory": str(aligned_scene["session"]), "photos": [{
        "id": "p2", "path": str(aligned_scene["photo"]), "width": 1600, "height": 1200, "mode": "manual", "focalPx": 1420.0,
        "manualPoints": [{"photoPx": list(map(float, p)), "panelMm": list(map(float, q))} for p, q in zip(uv, targets)],
    }]}
    photo = align_photos(request)["photos"][0]
    assert photo["status"] == "allineata", photo["message"]
    assert photo["method"] == "manuale"
    errors = _pixel_error(Camera.from_json(photo["camera"]), truth, aligned_scene["height"])
    assert np.median(errors) < 1.5


def test_alignment_failure_is_reported(tmp_path: Path, aligned_scene: dict) -> None:
    noise = np.random.default_rng(2).integers(0, 255, (600, 800, 3), dtype=np.uint8)
    path = tmp_path / "rumore.png"
    cv2.imwrite(str(path), noise)
    request = {"sessionDirectory": str(aligned_scene["session"]), "photos": [
        {"id": "p9", "path": str(path), "width": 800, "height": 600, "mode": "auto", "focalPx": 700.0},
    ]}
    photo = align_photos(request)["photos"][0]
    assert photo["status"] == "fallita"
    assert photo["message"]


# --------------------------------------------------------------------------------------------------------------------
# Proiezione con visibilità e colore


ORIGIN = np.array([150.0, 100.0])
BOX = (-20.0, 20.0, -15.0, 15.0, 20.0)


def _grid_face(corner, du, dv, nu: int, nv: int, outward) -> tuple[np.ndarray, np.ndarray]:
    """Faccia rettangolare suddivisa, con i triangoli orientati verso ``outward``."""
    a = np.arange(nu + 1) / nu
    b = np.arange(nv + 1) / nv
    ga, gb = np.meshgrid(a, b, indexing="ij")
    vertices = np.asarray(corner) + ga.ravel()[:, None] * np.asarray(du) + gb.ravel()[:, None] * np.asarray(dv)
    index = np.arange((nu + 1) * (nv + 1)).reshape(nu + 1, nv + 1)
    p, q, r, s = index[:-1, :-1].ravel(), index[1:, :-1].ravel(), index[1:, 1:].ravel(), index[:-1, 1:].ravel()
    faces = np.concatenate([np.stack([p, q, r], axis=1), np.stack([p, r, s], axis=1)])
    normal = np.cross(vertices[faces[0, 1]] - vertices[faces[0, 0]], vertices[faces[0, 2]] - vertices[faces[0, 0]])
    if normal @ np.asarray(outward) < 0:
        faces = faces[:, ::-1]
    return vertices, faces


def box_mesh() -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Scatola aperta sotto (cima e quattro lati), riferimento della presa; restituisce anche l'etichetta della faccia
    (0 cima, 1 −Y, 2 +Y, 3 −X, 4 +X) per triangolo."""
    x0, x1, y0, y1, h = BOX
    parts = [
        _grid_face([x0, y0, h], [x1 - x0, 0, 0], [0, y1 - y0, 0], 20, 15, [0, 0, 1]),
        _grid_face([x0, y0, 0], [x1 - x0, 0, 0], [0, 0, h], 20, 10, [0, -1, 0]),
        _grid_face([x0, y1, 0], [x1 - x0, 0, 0], [0, 0, h], 20, 10, [0, 1, 0]),
        _grid_face([x0, y0, 0], [0, y1 - y0, 0], [0, 0, h], 15, 10, [-1, 0, 0]),
        _grid_face([x1, y0, 0], [0, y1 - y0, 0], [0, 0, h], 15, 10, [1, 0, 0]),
    ]
    vertices, faces, labels, offset = [], [], [], 0
    for k, (v, f) in enumerate(parts):
        vertices.append(v)
        faces.append(f + offset)
        labels.append(np.full(len(f), k))
        offset += len(v)
    return np.concatenate(vertices), np.concatenate(faces), np.concatenate(labels)


def projection_scene(folder: Path, wall: bool) -> tuple[Path, Path, Camera, np.ndarray]:
    rows, cols = 220, 300
    height = np.zeros((rows, cols), np.float32)
    labels = np.zeros((rows, cols), np.uint16)
    x0, x1, y0, y1, h = BOX
    hold_cells = (slice(int(ORIGIN[1] + y0), int(ORIGIN[1] + y1)), slice(int(ORIGIN[0] + x0), int(ORIGIN[0] + x1)))
    height[hold_cells] = h
    labels[hold_cells] = 1
    if wall:
        height[70:78, 120:180] = 35.0  # parete davanti alla faccia −Y della presa
        labels[70:78, 120:180] = 2
    color = np.full((rows, cols, 3), 128, np.uint8)
    session = write_session(folder / "sessione", height, color, 1.0, labels)
    hold = folder / "sessione" / "holds" / "1"
    hold.mkdir(parents=True)
    vertices, faces, face_labels = box_mesh()
    write_ply(hold / "recon.ply", PlyMesh(vertices, faces, np.full((len(vertices), 3), 128, np.uint8)))
    (hold / "hold.json").write_text(json.dumps({"regionId": 1, "originPanelMm": [ORIGIN[0], ORIGIN[1], 0]}), encoding="utf-8")
    # Di fronte alla faccia −Y, spostata verso +X: la faccia +X è vista di taglio (radente), −X e +Y di spalle.
    camera = look_at([200, -250, 350], [150, 100, 10], 1400, 1600, 1200)
    return session, hold, camera, face_labels


def _photo_of_box(camera: Camera, face_colors_rgb: dict[int, tuple[int, int, int]]) -> np.ndarray:
    """Foto sintetica della scatola: facce piene (algoritmo del pittore), un riflesso bianco e un'ombra sulla cima."""
    vertices, faces, face_labels = box_mesh()
    panel = vertices + np.array([ORIGIN[0], ORIGIN[1], 0])
    uv, depth = camera.project(panel)
    image = np.full((camera.height, camera.width, 3), (110, 110, 110), np.uint8)
    order = np.argsort(-depth[faces].mean(axis=1))
    for t in order:
        rgb = face_colors_rgb[int(face_labels[t])]
        cv2.fillConvexPoly(image, np.round(uv[faces[t]] * 4).astype(np.int32), rgb[::-1], lineType=cv2.LINE_AA, shift=2)
    top_center, _ = camera.project(np.array([[ORIGIN[0], ORIGIN[1] + 5, 20]]))
    cv2.circle(image, tuple(int(c) for c in top_center[0]), 14, (255, 255, 255), -1)
    shadow, _ = camera.project(np.array([[ORIGIN[0] - 12, ORIGIN[1] + 8, 20]]))
    cv2.circle(image, tuple(int(c) for c in shadow[0]), 12, (15, 15, 15), -1)
    return image


def _contour_around_box(camera: Camera) -> list[list[float]]:
    x0, x1, y0, y1, h = BOX
    corners = np.array([[x, y, z] for x in (x0 - 3, x1 + 3) for y in (y0 - 3, y1 + 3) for z in (0, h)]) + [ORIGIN[0], ORIGIN[1], 0]
    uv, _ = camera.project(corners)
    hull = cv2.convexHull(uv.astype(np.float32)).reshape(-1, 2)
    return hull.astype(float).tolist()


def test_projection_selects_visible_triangles_and_samples_color(tmp_path: Path) -> None:
    session, hold, camera, face_labels = projection_scene(tmp_path, wall=False)
    photo = tmp_path / "foto.png"
    cv2.imwrite(str(photo), _photo_of_box(camera, {0: (200, 40, 40), 1: (170, 35, 35), 2: (0, 255, 0), 3: (160, 30, 30), 4: (160, 30, 30)}))
    request = {"sessionDirectory": str(session), "holdDirectory": str(hold), "transfers": [
        {"id": "r1", "camera": camera.to_json(), "contourPx": _contour_around_box(camera), "sampleColor": True, "photoPath": str(photo)},
    ]}
    result = run_transfers(request)
    item = result["transfers"][0]
    assert item["ok"], item.get("error")
    selected = np.zeros(result["triangleCount"], bool)
    selected[item["triangles"]] = True
    assert selected[face_labels == 0].mean() > 0.97      # cima: tutta
    assert selected[face_labels == 1].mean() > 0.97      # faccia verso la camera: tutta
    assert not selected[face_labels == 2].any()          # faccia opposta: mai
    assert not selected[face_labels == 3].any()          # lato di spalle: nascosto
    assert not selected[face_labels == 4].any()          # lato di taglio: scartato come radente
    assert item["grazingTriangles"] > 0                   # (i triangoli radenti coperti da altri contano come nascosti)
    # Colore: rosso della cima e della faccia vista, senza riflesso e ombra.
    assert np.allclose(item["color"]["srgb"], [200, 40, 40], atol=25)


def test_projection_respects_occluders_from_the_raster(tmp_path: Path) -> None:
    session, hold, camera, face_labels = projection_scene(tmp_path, wall=True)
    request = {"sessionDirectory": str(session), "holdDirectory": str(hold), "transfers": [
        {"id": "r1", "camera": camera.to_json(), "contourPx": _contour_around_box(camera)},
    ]}
    item = run_transfers(request)["transfers"][0]
    selected = np.zeros(len(face_labels), bool)
    selected[item["triangles"]] = True
    assert not selected[face_labels == 1].any()          # faccia −Y dietro la parete
    assert 0.2 < selected[face_labels == 0].mean() < 0.95  # cima in parte nascosta
    assert item["hiddenTriangles"] > 0


def test_contour_outside_the_hold_selects_nothing(tmp_path: Path) -> None:
    session, hold, camera, _ = projection_scene(tmp_path, wall=False)
    request = {"sessionDirectory": str(session), "holdDirectory": str(hold), "transfers": [
        {"id": "r1", "camera": camera.to_json(), "contourPx": [[10, 10], [60, 10], [60, 60], [10, 60]]},
    ]}
    item = run_transfers(request)["transfers"][0]
    assert item["ok"] and item["triangleCount"] == 0
    assert item["warnings"]


# --------------------------------------------------------------------------------------------------------------------
# Piano robusto e forme dalla foto


def test_fit_plane_is_robust_to_outliers() -> None:
    rng = np.random.default_rng(4)
    normal = np.array([0.2, -0.1, 1.0])
    normal /= np.linalg.norm(normal)
    e1 = np.cross(normal, [1, 0, 0])
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(normal, e1)
    uv = rng.uniform(-20, 20, (600, 2))
    points = uv[:, :1] * e1 + uv[:, 1:] * e2 + rng.normal(0, 0.15, (600, 1)) * normal + [5, 5, 30]
    outliers = rng.uniform(-20, 20, (250, 3)) + [5, 5, 30]
    center, fitted, inliers = photoshape.fit_plane(np.concatenate([points, outliers]), rng)
    assert np.degrees(np.arccos(abs(fitted @ normal))) < 1.0
    assert inliers[:600].mean() > 0.95
    assert inliers[600:].mean() < 0.3


def _top_contour(camera: Camera, shrink: float = 1.0) -> list[list[float]]:
    hx, hy = glossy_scene.TOP_HALF_X - shrink, glossy_scene.TOP_HALF_Y - shrink
    corners = np.array([[-hx, -hy, glossy_scene.HEIGHT], [hx, -hy, glossy_scene.HEIGHT], [hx, hy, glossy_scene.HEIGHT], [-hx, hy, glossy_scene.HEIGHT]])
    uv, _ = camera.project(corners)
    return uv.tolist()


def frustum_with_small_hole() -> PlyMesh:
    """Tronco del test della zona lucida con il buco della fascia più piccolo (15 × 4,5 mm di semilato): resta un
    bordo buono di 3 mm attorno, che l'utente segue con il contorno sulla foto."""
    saved = glossy_scene.HOLE_HALF_X, glossy_scene.HOLE_HALF_Y
    glossy_scene.HOLE_HALF_X, glossy_scene.HOLE_HALF_Y = 15.0, 4.5
    try:
        return glossy_scene.glossy_frustum()
    finally:
        glossy_scene.HOLE_HALF_X, glossy_scene.HOLE_HALF_Y = saved


@pytest.fixture(scope="module")
def shape_runs(tmp_path_factory: pytest.TempPathFactory) -> dict:
    folder = tmp_path_factory.mktemp("forme")
    mesh = frustum_with_small_hole()
    camera = look_at([10, -120, 260], [0, 0, 15], 2000, 2400, 1800)
    transform = {"originMm": [0, 0], "surface": [0, 0, 0, 0, 0, 0]}
    runs = {}
    for name, shape in (("piana", "piana"), ("curva", "curva")):
        runs[name] = glossy_scene.run_case(folder, mesh, name, photoShapes=[
            {"id": "r1", "shape": shape, "contourPx": _top_contour(camera, 0.0), "camera": camera.to_json(), "edgeMarginMm": 1.0},
        ], panelTransform=transform)
    runs["senza"] = glossy_scene.run_case(folder, mesh, "senza")
    return runs


def test_flat_shape_replaces_glossy_band(shape_runs: dict) -> None:
    metrics, recon = shape_runs["piana"]
    block = metrics["photoShapes"]
    assert block["enabled"] and block["applied"]
    shape = block["shapes"][0]
    assert shape["applied"], shape.get("message")
    assert shape["tiltDeg"] < 1.5
    assert shape["fitRmsMm"] < 0.5
    shaped = recon.extra["shaped"]
    assert (shaped > 0).sum() > 50
    top = recon.vertices[shaped > 0]
    assert np.sqrt(np.mean((top[:, 2] - glossy_scene.HEIGHT) ** 2)) < 0.35
    # Le isole a quota sbagliata e i dati scadenti non lasciano traccia sopra la fascia.
    band = glossy_scene.band_vertices(recon)
    assert np.abs(band[:, 2] - glossy_scene.HEIGHT).max() < 1.0
    # La superficie voluta non conta come inventata per lo stato.
    assert block["reconstructedAreaRatioOutsideIntended"] <= metrics["reconstructedAreaRatio"]
    assert shape["meshDeviationMm"]["rms"] < 0.35


def test_curved_shape_runs_and_without_shapes_nothing_changes(shape_runs: dict) -> None:
    metrics, recon = shape_runs["curva"]
    assert metrics["photoShapes"]["shapes"][0]["applied"]
    band = glossy_scene.band_vertices(recon)
    assert np.abs(band[:, 2] - glossy_scene.HEIGHT).max() < 1.5
    metrics_without, recon_without = shape_runs["senza"]
    assert metrics_without["photoShapes"] == {"enabled": False}
    assert "shaped" not in recon_without.extra


def test_shape_with_contour_outside_is_not_applied(tmp_path: Path) -> None:
    mesh = glossy_scene.glossy_frustum()
    camera = look_at([10, -120, 260], [0, 0, 15], 2000, 2400, 1800)
    metrics, recon = glossy_scene.run_case(tmp_path, mesh, "fuori", photoShapes=[
        {"id": "r7", "shape": "piana", "contourPx": [[5, 5], [40, 5], [40, 40], [5, 40]], "camera": camera.to_json()},
    ], panelTransform={"originMm": [0, 0], "surface": [0, 0, 0, 0, 0, 0]})
    shape = metrics["photoShapes"]["shapes"][0]
    assert not shape["applied"]
    assert shape["message"]
    assert not (recon.extra["shaped"] > 0).any()


def test_cli_photo_import_writes_preview_and_exif(tmp_path: Path) -> None:
    from holds_worker import cli

    image = textured_panel(1200, 2000)
    ok, encoded = cv2.imencode(".jpg", image)
    assert ok
    exif_jpeg = _jpeg_with_exif()
    app1 = exif_jpeg[2:-2]  # blocco APP1 senza SOI e EOI
    photo = tmp_path / "foto.jpg"
    photo.write_bytes(encoded.tobytes()[:2] + app1 + encoded.tobytes()[2:])
    preview = tmp_path / "anteprima.jpg"
    result = tmp_path / "esito.json"
    assert cli.main(["photos-import", "--input", str(photo), "--preview", str(preview), "--result", str(result)]) == 0
    data = json.loads(result.read_text(encoding="utf-8"))
    assert (data["width"], data["height"]) == (2000, 1200)
    assert max(data["previewWidth"], data["previewHeight"]) == 1600
    assert data["exif"]["make"] == "Prova"
    assert data["focalPx"] == pytest.approx(24 * 250 * 2000 / 6000)
    assert cv2.imread(str(preview)).shape[:2] == (data["previewHeight"], data["previewWidth"])
    bad = tmp_path / "rotta.jpg"
    bad.write_bytes(b"non una foto")
    assert cli.main(["photos-import", "--input", str(bad), "--preview", str(preview), "--result", str(result)]) == 1
