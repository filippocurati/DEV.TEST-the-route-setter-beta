"""Test della zona lucida ricostruita come superficie tesa (``glossyFill``), su un tronco di piramide sintetico:
fascia piana in cima bucata, con isole a quota sbagliata e una alla quota giusta (come il lingotto lucido)."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest

from holds_worker import glossyfill, meshutil
from holds_worker.glossyfill import GlossyFillParams, solve_tense_surface
from holds_worker.plyio import PlyMesh, read_ply, write_ply
from holds_worker.reconstruct import Params, reconstruct

HALF_X, HALF_Y = 30.0, 20.0
TOP_HALF_X, TOP_HALF_Y = 20.0, 8.0
HEIGHT = 20.0
STEP = 0.5
HOLE_HALF_X, HOLE_HALF_Y = 17.0, 6.0
MARGIN = 3.0

# Isole nella fascia bucata: (x0, x1, y0, y1, quota). Una profonda (riflesso), una 3 mm sotto, una alla quota giusta.
DEEP_ISLAND = (-13.0, -7.0, -3.0, 3.0, 8.0)
LOW_ISLAND = (0.0, 6.0, -3.0, 3.0, HEIGHT - 3.0)
GOOD_ISLAND = (9.0, 15.0, -3.0, 3.0, HEIGHT + 0.3)


def frustum_height(x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Tronco di piramide: fascia piana a quota ``HEIGHT``, facce inclinate fino al pannello (Z = 0)."""
    slope_y = (HALF_Y - np.abs(y)) * HEIGHT / (HALF_Y - TOP_HALF_Y)
    slope_x = (HALF_X - np.abs(x)) * HEIGHT / (HALF_X - TOP_HALF_X)
    return np.clip(np.minimum.reduce([np.full_like(x, HEIGHT), slope_x, slope_y]), 0.0, None)


def grid_mesh(x0: float, x1: float, y0: float, y1: float, height) -> tuple[np.ndarray, np.ndarray]:
    """Griglia triangolata al passo ``STEP`` con quota data da ``height(x, y)`` (o costante)."""
    xs = np.arange(x0, x1 + STEP / 2, STEP)
    ys = np.arange(y0, y1 + STEP / 2, STEP)
    gx, gy = np.meshgrid(xs, ys, indexing="ij")
    gz = height(gx, gy) if callable(height) else np.full(gx.shape, float(height))
    vertices = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1)
    nx, ny = gx.shape
    index = np.arange(nx * ny).reshape(nx, ny)
    a, b = index[:-1, :-1].ravel(), index[1:, :-1].ravel()
    c, d = index[1:, 1:].ravel(), index[:-1, 1:].ravel()
    faces = np.concatenate([np.stack([a, b, c], axis=1), np.stack([a, c, d], axis=1)])
    return vertices, faces


def junk_mesh(seed: int = 3) -> tuple[np.ndarray, np.ndarray]:
    """Dati scadenti sopra il buco, come la fotogrammetria sul lucido: vertici radi (passo 5 mm) a quote rumorose
    (±2,5 mm), uniti da triangoli grandi."""
    vertices, faces = grid_mesh(-HOLE_HALF_X + 1, HOLE_HALF_X - 1, -HOLE_HALF_Y + 1, HOLE_HALF_Y - 1, HEIGHT)
    keep = (np.round(vertices[:, 0] / STEP) % 10 == 0) & (np.round(vertices[:, 1] / STEP) % 10 == 0)
    coarse = vertices[keep]
    xs, ys = np.unique(coarse[:, 0]), np.unique(coarse[:, 1])
    gx, gy = np.meshgrid(xs, ys, indexing="ij")
    rng = np.random.default_rng(seed)
    gz = HEIGHT + rng.uniform(-2.5, 2.5, gx.shape)
    vertices = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1)
    nx, ny = gx.shape
    index = np.arange(nx * ny).reshape(nx, ny)
    a, b = index[:-1, :-1].ravel(), index[1:, :-1].ravel()
    c, d = index[1:, 1:].ravel(), index[:-1, 1:].ravel()
    return vertices, np.concatenate([np.stack([a, b, c], axis=1), np.stack([a, c, d], axis=1)])


def glossy_frustum(hole: bool = True, islands: bool = True, junk: bool = True) -> PlyMesh:
    """Tronco di piramide su pannello, con la fascia in cima bucata e, dentro il buco, isole e dati scadenti."""
    vertices, faces = grid_mesh(-HALF_X - MARGIN, HALF_X + MARGIN, -HALF_Y - MARGIN, HALF_Y + MARGIN, frustum_height)
    if hole:
        centroids = vertices[faces].mean(axis=1)
        inside = (np.abs(centroids[:, 0]) < HOLE_HALF_X) & (np.abs(centroids[:, 1]) < HOLE_HALF_Y)
        vertices, faces = meshutil.compact(vertices, faces[~inside])[:2]
    parts_v, parts_f = [vertices], [faces]
    offset = len(vertices)
    junk_start = offset
    if junk:
        junk_vertices, junk_faces = junk_mesh()
        parts_v.append(junk_vertices)
        parts_f.append(junk_faces + offset)
        offset += len(junk_vertices)
    for x0, x1, y0, y1, z in (DEEP_ISLAND, LOW_ISLAND, GOOD_ISLAND) if islands else ():
        island_vertices, island_faces = grid_mesh(x0, x1, y0, y1, z)
        parts_v.append(island_vertices)
        parts_f.append(island_faces + offset)
        if junk:
            # Un triangolo (grande, quindi scadente) lega l'isola ai dati scadenti, come nella fotogrammetria: così
            # l'isola non cade nel filtro delle componenti piccole della ricostruzione.
            center = np.array([(x0 + x1) / 2, (y0 + y1) / 2])
            nearest = int(np.argmin(np.linalg.norm(junk_vertices[:, :2] - center, axis=1)))
            parts_f.append(np.array([[offset, offset + 1, junk_start + nearest]]))
        offset += len(island_vertices)
    vertices = np.concatenate(parts_v)
    faces = np.concatenate(parts_f)
    colors = np.tile([40, 160, 200], (len(vertices), 1)).astype(np.uint8)
    return PlyMesh(vertices, faces, colors)


def run_case(tmp_path: Path, mesh: PlyMesh, name: str, glossy: dict | None = None, **extra) -> tuple[dict, PlyMesh]:
    folder = tmp_path / name
    folder.mkdir()
    write_ply(folder / "raw.ply", mesh)
    hx, hy = HALF_X + MARGIN, HALF_Y + MARGIN
    params = {
        "cutHeightMm": 1.5, "voxelMm": 0.4, "poissonDepth": None, "targetTriangles": 8000, "maxTriangles": 12000,
        "smoothingIterations": 0, "corrections": [],
        "contour": [[[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]]],
    }
    if glossy is not None:
        params["glossyFill"] = glossy
    params.update(extra)
    (folder / "params.json").write_text(json.dumps(params), encoding="utf-8")
    metrics = reconstruct(folder / "raw.ply", Params.load(folder / "params.json"), folder / "recon.ply", folder / "metrics.json")
    return metrics, read_ply(folder / "recon.ply")


def band_vertices(recon: PlyMesh, half_x: float = HOLE_HALF_X - 2, half_y: float = HOLE_HALF_Y - 1) -> np.ndarray:
    """Vertici della superficie superiore sopra il buco della fascia."""
    v = recon.vertices
    return v[(np.abs(v[:, 0]) < half_x) & (np.abs(v[:, 1]) < half_y) & (v[:, 2] > 2.0)]


def face_vertices(recon: PlyMesh) -> np.ndarray:
    """Vertici delle due facce inclinate lunghe, lontano dagli spigoli."""
    v = recon.vertices
    return v[(np.abs(v[:, 0]) < 15) & (np.abs(v[:, 1]) > TOP_HALF_Y + 2) & (np.abs(v[:, 1]) < HALF_Y - 3) & (v[:, 2] > 2)]


@pytest.fixture(scope="module")
def runs(tmp_path_factory: pytest.TempPathFactory) -> dict:
    """Ricostruzioni condivise: passo spento, acceso con le tre opzioni per le isole."""
    tmp_path = tmp_path_factory.mktemp("glossy")
    mesh = glossy_frustum()
    result = {"off": run_case(tmp_path, mesh, "off")}
    for mode in ("discard", "coherent", "keep"):
        result[mode] = run_case(tmp_path, mesh, mode, {"enabled": True, "islands": mode})
    return result


def test_params_defaults_and_validation() -> None:
    """Oggetto assente: passo spento. Valori non ammessi: predefiniti. ``enabled`` assente con l'oggetto: acceso."""
    assert not GlossyFillParams.from_json(None).enabled
    params = GlossyFillParams.from_json({})
    assert params.enabled and params.islands == "coherent" and params.surface == "membrane"
    assert params.coverage_window_mm == 5.0 and params.coverage_threshold == 0.5 and params.min_area_mm2 == 50.0
    params = GlossyFillParams.from_json({"enabled": False, "islands": "boh", "surface": "boh", "coverageThreshold": 3})
    assert not params.enabled and params.islands == "coherent" and params.surface == "membrane"
    assert params.coverage_threshold == 1.0


def test_membrane_between_two_crests_is_ruled() -> None:
    """Membrana tra due bordi dritti a quote diverse: la superficie è il piano che li unisce."""
    known = np.zeros((40, 21), dtype=bool)
    known[:, 0] = known[:, -1] = True
    values = np.zeros(known.shape)
    values[:, 0], values[:, -1] = 10.0, 20.0
    unknown = ~known
    unknown[0, :] = unknown[-1, :] = False  # bordo libero sui lati corti
    height = solve_tense_surface(known, values, unknown, "membrane")
    expected = np.linspace(10, 20, 21)[None, :].repeat(40, axis=0)
    assert np.nanmax(np.abs(height[unknown] - expected[unknown])) < 1e-6


def test_step_off_leaves_result_unchanged(tmp_path: Path, runs: dict, monkeypatch: pytest.MonkeyPatch) -> None:
    """Senza l'oggetto, con ``null`` o con ``enabled: false`` il passo non viene eseguito, la nuvola per la Poisson è
    la stessa e non c'è la proprietà ``filled``."""
    def forbidden(*args, **kwargs):
        raise AssertionError("glossy_fill chiamata con il passo spento")

    monkeypatch.setattr(glossyfill, "glossy_fill", forbidden)
    metrics_off, recon_off = runs["off"]
    assert metrics_off["glossyFill"] == {"enabled": False}
    assert "filled" not in recon_off.extra
    for name, glossy in (("null", None), ("disabled", {"enabled": False, "islands": "keep"})):
        folder_mesh = glossy_frustum()
        if glossy is None:
            metrics, recon = run_case(tmp_path, folder_mesh, name, glossyFill=None)
        else:
            metrics, recon = run_case(tmp_path, folder_mesh, name, glossy)
        assert metrics["glossyFill"] == {"enabled": False}
        # La Poisson e la decimazione non sono deterministiche al bit tra due esecuzioni: si confrontano l'ingresso
        # della Poisson e le misure.
        assert metrics["pointCloud"] == metrics_off["pointCloud"]
        assert metrics["volumeMm3"] == pytest.approx(metrics_off["volumeMm3"], rel=1e-3)
        assert "filled" not in recon.extra


def test_without_step_band_follows_wrong_islands(runs: dict) -> None:
    """Controllo del caso di prova: senza il passo la Poisson segue l'isola profonda e la fascia non è piana."""
    band = band_vertices(runs["off"][1])
    assert np.sqrt(np.mean((band[:, 2] - HEIGHT) ** 2)) > 0.6


@pytest.mark.parametrize("mode", ["discard", "coherent"])
def test_band_is_flat_and_faces_unchanged(runs: dict, mode: str) -> None:
    """Con il passo acceso la fascia è piana entro la tolleranza e le facce misurate non cambiano."""
    metrics, recon = runs[mode]
    assert metrics["checksPassed"], metrics["failedChecks"]
    band = band_vertices(recon)
    deviation = band[:, 2] - HEIGHT
    assert len(band) > 20
    assert np.sqrt(np.mean(deviation ** 2)) < 0.25, deviation
    assert np.abs(deviation).max() < 0.8
    # Facce inclinate: stessa distanza dalla superficie vera che senza il passo (entro 0,05 mm) e piccola in assoluto.
    faces_on = face_vertices(recon)
    faces_off = face_vertices(runs["off"][1])
    error_on = np.abs(faces_on[:, 2] - frustum_height(faces_on[:, 0], faces_on[:, 1])).mean()
    error_off = np.abs(faces_off[:, 2] - frustum_height(faces_off[:, 0], faces_off[:, 1])).mean()
    assert error_on < 0.15
    assert error_on < error_off + 0.05


def test_metrics_and_filled_property(runs: dict) -> None:
    """Metriche del passo e proprietà ``filled``: marcata sopra il buco, non sulle facce."""
    metrics, recon = runs["discard"]
    glossy = metrics["glossyFill"]
    assert glossy["enabled"] and glossy["applied"]
    hole_area = (2 * HOLE_HALF_X) * (2 * HOLE_HALF_Y)
    assert 0.6 * hole_area < glossy["areaMm2"] < 1.3 * hole_area
    assert glossy["zones"] == 1
    assert glossy["islands"]["found"] == 3 and glossy["islands"]["kept"] == 0
    assert glossy["discardedPoints"] > 0 and glossy["addedPoints"] > 0
    assert glossy["meshDeviationMm"]["rms"] < 0.3
    filled = recon.extra["filled"].astype(bool)
    v = recon.vertices
    above_hole = (np.abs(v[:, 0]) < HOLE_HALF_X - 3) & (np.abs(v[:, 1]) < HOLE_HALF_Y - 2) & (v[:, 2] > 10)
    assert filled[above_hole].mean() > 0.95
    assert not filled[np.abs(v[:, 1]) > TOP_HALF_Y + 1].any()
    assert "reconstructed" in recon.extra
    # Superficie della zona riempita ed esclusa dalla soglia dello stato automatico (C#): quella inventata fuori dalla
    # zona è una parte di quella totale.
    assert glossy["filledSurfaceAreaRatio"] > 0.05
    assert 0 <= glossy["reconstructedAreaRatioOutsideFill"] <= metrics["reconstructedAreaRatio"]
    assert glossy["reconstructedAreaRatioOutsideFill"] < metrics["reconstructedAreaRatio"] or metrics["reconstructedAreaRatio"] == 0


def test_island_options(runs: dict) -> None:
    """Isole: ``discard`` le scarta tutte, ``coherent`` tiene solo quella alla quota giusta, ``keep`` tutte."""
    found = {mode: runs[mode][0]["glossyFill"]["islands"] for mode in ("discard", "coherent", "keep")}
    assert found["discard"]["kept"] == 0
    assert found["coherent"]["kept"] == 1 and found["coherent"]["discarded"] == 2
    assert found["keep"]["kept"] == 3
    # Con "keep" l'isola profonda resta: la fascia ha un avvallamento sopra di essa.
    recon = runs["keep"][1]
    x0, x1, y0, y1, z = DEEP_ISLAND
    v = recon.vertices
    over = (v[:, 0] > x0 + 1) & (v[:, 0] < x1 - 1) & (v[:, 1] > y0 + 1) & (v[:, 1] < y1 - 1) & (v[:, 2] > 2)
    assert np.median(v[over, 2]) < HEIGHT - 2.5


def test_pure_hole_is_left_to_poisson(tmp_path: Path) -> None:
    """Un buco senza alcun dato (nessuna isola, nessun triangolo) non è zona lucida: lo chiude la Poisson."""
    metrics, recon = run_case(tmp_path, glossy_frustum(islands=False, junk=False), "hole", {"enabled": True})
    glossy = metrics["glossyFill"]
    assert glossy["skippedHoleZones"] == 1
    assert glossy["areaMm2"] == 0
    assert not recon.extra["filled"].any()
