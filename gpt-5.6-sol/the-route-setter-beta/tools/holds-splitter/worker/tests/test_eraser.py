"""Test della gomma: punti tolti, impronta della base ristretta, mesh chiusa, pezzi staccati, regola dei triangoli."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest

from holds_worker import eraser, meshutil
from holds_worker.plyio import PlyMesh, read_ply, write_ply
from holds_worker.reconstruct import Params, reconstruct

HALF = 40.0


def heightfield(height, x0: float = -30.0, x1: float = 40.0, y0: float = -28.0, y1: float = 28.0, step: float = 0.7) -> PlyMesh:
    """Superficie aperta a quota z = height(x, y) su una griglia (come una regione estratta con il pannello a Z = 0)."""
    xs = np.arange(x0, x1 + step / 2, step)
    ys = np.arange(y0, y1 + step / 2, step)
    gx, gy = np.meshgrid(xs, ys, indexing="ij")
    gz = height(gx, gy)
    vertices = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1)
    nx, ny = len(xs), len(ys)
    index = np.arange(nx * ny).reshape(nx, ny)
    a, b, c, d = index[:-1, :-1].ravel(), index[1:, :-1].ravel(), index[1:, 1:].ravel(), index[:-1, 1:].ravel()
    faces = np.concatenate([np.stack([a, b, c], axis=1), np.stack([a, c, d], axis=1)])
    colors = np.tile([200, 60, 30], (len(vertices), 1)).astype(np.uint8)
    colors[vertices[:, 2] <= 0] = [128, 128, 128]
    return PlyMesh(vertices, faces, colors)


def dome(x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Presa a paraboloide alta 12 mm con raggio 20 mm."""
    return np.maximum(0.0, 12.0 * (1 - (x * x + y * y) / 400.0))


def dome_with_flake(x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Presa più una scaglia di pannello alta 3 mm attaccata al piede (x 16–28, |y| < 4)."""
    flake = np.where((x >= 16) & (x <= 28) & (np.abs(y) < 4), 3.0, 0.0)
    return np.maximum(dome(x, y), flake)


def dome_with_bridge(x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Presa più un pezzo isolato (x 27–35, |y| < 5, alto 6 mm) collegato da un ponticello stretto alto 3 mm."""
    bridge = np.where((x >= 16) & (x <= 28) & (np.abs(y) < 1.2), 3.0, 0.0)
    piece = np.where((x >= 27) & (x <= 35) & (np.abs(y) < 5), 6.0, 0.0)
    return np.maximum(dome(x, y), np.maximum(bridge, piece))


def run(tmp_path: Path, mesh: PlyMesh, **overrides) -> tuple[dict, PlyMesh]:
    raw = tmp_path / "raw.ply"
    write_ply(raw, mesh)
    params = {
        "cutHeightMm": 1.5, "voxelMm": 0.4, "poissonDepth": None, "targetTriangles": 5000, "maxTriangles": 8000,
        "smoothingIterations": 0, "corrections": [],
        "contour": [[[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]]],
    }
    params.update(overrides)
    params_path = tmp_path / "params.json"
    params_path.write_text(json.dumps(params), encoding="utf-8")
    metrics = reconstruct(raw, Params.load(params_path), tmp_path / "recon.ply", tmp_path / "metrics.json")
    assert json.loads((tmp_path / "metrics.json").read_text(encoding="utf-8")) == json.loads(json.dumps(metrics))
    return metrics, read_ply(tmp_path / "recon.ply")


def base_extent_x(recon: PlyMesh) -> float:
    """X massima della base (vertici a Z = 0)."""
    return float(recon.vertices[recon.vertices[:, 2] == 0, 0].max())


FLAKE_STROKES = [{"id": "g1", "radiusMm": 5.0, "points": [[19.0, 0.0, 3.0], [29.0, 0.0, 3.0]]}]


def test_without_strokes_nothing_changes(tmp_path: Path) -> None:
    """Senza tratti: nessuna proprietà "erased", blocco eraser spento, la scaglia resta nell'impronta."""
    metrics, recon = run(tmp_path, heightfield(dome_with_flake))
    assert metrics["eraser"] == {"enabled": False}
    assert "erased" not in recon.extra
    assert base_extent_x(recon) > 26.0


def test_flake_is_erased_and_base_footprint_shrinks(tmp_path: Path) -> None:
    """La scaglia sotto il tratto sparisce: impronta della base ristretta sul perimetro, mesh chiusa con base piatta,
    punti tolti contati, bordo della cancellazione non contato come buco, superficie richiusa esclusa dalla soglia."""
    before_dir = tmp_path / "prima"
    before_dir.mkdir()
    baseline, baseline_recon = run(before_dir, heightfield(dome_with_flake))
    metrics, recon = run(tmp_path, heightfield(dome_with_flake), eraserStrokes=FLAKE_STROKES)
    block = metrics["eraser"]
    assert block["enabled"] and block["applied"]
    assert block["removedPoints"] > 50
    assert block["removedAreaMm2"] > 50
    assert block["footprintAfterMm2"] < block["footprintBeforeMm2"] - 40
    assert block["footprintBeforeMm2"] == pytest.approx(baseline["pointCloud"]["basePoints"] * 0.4 ** 2, abs=0.06)
    assert block["detachedPieces"] == 0
    # Impronta: la base non arriva più alla scaglia (x fino a 28) ma resta quella del paraboloide (raggio ~18–20).
    assert base_extent_x(baseline_recon) > 26.0
    assert base_extent_x(recon) < 21.0
    assert metrics["checksPassed"], metrics["failedChecks"]
    assert meshutil.is_closed_and_consistent(recon.faces)
    assert abs(recon.vertices[:, 2].min()) <= 0.001
    # Niente della scaglia: nessun vertice sopra la base oltre x = 22.
    assert not np.any((recon.vertices[:, 0] > 22) & (recon.vertices[:, 2] > 0.5))
    # Il bordo lasciato dalla gomma non è un buco della scansione (prima il bordo tagliato della scaglia lo era).
    assert baseline["openBoundaries"]["count"] == 1
    assert metrics["openBoundaries"]["count"] == 0
    assert "erased" in recon.extra
    assert block["reconstructedAreaRatioOutsideIntended"] <= metrics["reconstructedAreaRatio"] + 1e-9
    assert block["removedVolumeMm3"] > 0


def test_bridge_erased_leaves_detached_piece_removed(tmp_path: Path) -> None:
    """Cancellando il ponticello il pezzo isolato resta staccato: viene tolto (si tiene il più grande) con un avviso."""
    strokes = [{"id": "g1", "radiusMm": 2.5, "points": [[23.0, 0.0, 3.0]]}]
    metrics, recon = run(tmp_path, heightfield(dome_with_bridge), eraserStrokes=strokes)
    block = metrics["eraser"]
    assert block["applied"]
    assert block["detachedPieces"] == 1
    assert block["detachedAreaMm2"] > 50
    assert any("staccat" in text for text in block["warnings"])
    assert any(text.startswith("gomma:") for text in metrics["warnings"])
    assert meshutil.is_closed_and_consistent(recon.faces)
    # Il pezzo (x 27–35, alto 6 mm) non c'è più, né sopra né nella base.
    assert not np.any(recon.vertices[:, 0] > 26)


def test_stroke_away_from_the_scan_removes_nothing(tmp_path: Path) -> None:
    strokes = [{"id": "g1", "radiusMm": 2.0, "points": [[0.0, 0.0, 60.0]]}]
    metrics, recon = run(tmp_path, heightfield(dome), eraserStrokes=strokes)
    block = metrics["eraser"]
    assert block["enabled"] and not block["applied"]
    assert block["removedPoints"] == 0
    assert block["footprintAfterMm2"] == block["footprintBeforeMm2"]
    assert not recon.extra["erased"].any()


def test_large_removal_warns(tmp_path: Path) -> None:
    strokes = [{"id": "g1", "radiusMm": 9.0, "points": [[-6.0, 0.0, 10.0], [6.0, 0.0, 10.0]]}]
    metrics, recon = run(tmp_path, heightfield(dome), eraserStrokes=strokes)
    block = metrics["eraser"]
    assert block["removedAreaRatio"] > eraser.LARGE_REMOVAL_RATIO
    assert any("parte della presa" in text for text in block["warnings"])
    assert meshutil.is_closed_and_consistent(recon.faces)
    assert block["erasedSurfaceAreaRatio"] > 0.05


def test_points_in_strokes_matches_brute_force() -> None:
    rng = np.random.default_rng(3)
    points = rng.uniform(-30, 30, size=(5000, 3))
    strokes = [eraser.Stroke("g1", 6.0, np.array([[-20.0, 0, 0], [0, 10, 5], [15, -5, -3]])),
               eraser.Stroke("g2", 3.5, np.array([[4.0, 4, 4]]))]
    fast = eraser.points_in_strokes(points, strokes)
    brute = np.zeros(len(points), dtype=bool)
    for stroke in strokes:
        for a, b in stroke.segments():
            brute |= eraser.segment_distance_squared(a, b, points) <= stroke.radius_mm ** 2
    assert np.array_equal(fast, brute)
    assert brute.sum() > 50


def test_triangle_rule_vertex_or_centroid() -> None:
    """Stessa regola dell'anteprima (strokes.ts): un vertice o il baricentro nel volume."""
    vertices = np.array([[0, 0, 0], [10, 0, 0], [0, 10, 0], [20, 0, 0], [20, 10, 0]], dtype=np.float64)
    faces = np.array([[0, 1, 2], [1, 3, 4]])
    centroid = [eraser.Stroke("g1", 0.5, np.array([[10 / 3, 10 / 3, 0]]))]
    assert eraser.faces_in_strokes(vertices, faces, centroid).tolist() == [True, False]
    vertex = [eraser.Stroke("g1", 0.5, np.array([[20.0, 0, 0]]))]
    assert eraser.faces_in_strokes(vertices, faces, vertex).tolist() == [False, True]


def test_params_without_strokes_key_loads_empty(tmp_path: Path) -> None:
    path = tmp_path / "params.json"
    path.write_text(json.dumps({"cutHeightMm": 1.5}), encoding="utf-8")
    assert Params.load(path).eraser_strokes == []
    path.write_text(json.dumps({"eraserStrokes": [{"id": "g1", "radiusMm": 2, "points": [[1, 2, 3], [4, 5, 6]]}]}), encoding="utf-8")
    strokes = Params.load(path).eraser_strokes
    assert len(strokes) == 1 and strokes[0].points.shape == (2, 3)
