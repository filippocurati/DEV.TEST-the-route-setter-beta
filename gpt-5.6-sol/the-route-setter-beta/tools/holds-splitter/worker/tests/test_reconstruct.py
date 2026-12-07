"""Test della ricostruzione della singola presa (§10.3), su mesh sintetiche di poche migliaia di triangoli."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest

from holds_worker import meshutil
from holds_worker.cli import EXIT_CHECKS_FAILED, EXIT_OK
from holds_worker.plyio import PlyMesh, read_ply, write_ply
from holds_worker.reconstruct import Params, reconstruct

WORKER_DIR = Path(__file__).resolve().parents[1]
RADIUS = 20.0
MARGIN = 3.0


def hemisphere_on_panel(radius: float = RADIUS, rings: int = 36, segments: int = 96,
                        hole_deg: float = 0.0, colors: str = "single") -> PlyMesh:
    """Semisfera aperta alla base raccordata a una corona di pannello a Z = 0 (come una regione estratta).

    ``hole_deg`` > 0 toglie la calotta superiore entro quell'angolo dal polo (zona mancante della scansione).
    ``colors``: ``single`` (rosso) oppure ``split`` (rosso per x < 0, blu per x ≥ 0).
    """
    vertices = [[0.0, 0.0, radius]]
    for ring in range(1, rings + 1):
        polar = (np.pi / 2) * ring / rings
        for segment in range(segments):
            azimuth = 2 * np.pi * segment / segments
            vertices.append([radius * np.sin(polar) * np.cos(azimuth), radius * np.sin(polar) * np.sin(azimuth), radius * np.cos(polar)])
    # Corona di pannello: due anelli a Z = 0 fino al margine.
    for extra, r in enumerate((radius + 1.5, radius + MARGIN)):
        for segment in range(segments):
            azimuth = 2 * np.pi * segment / segments
            vertices.append([r * np.cos(azimuth), r * np.sin(azimuth), 0.0])
    faces = []
    for segment in range(segments):
        faces.append([0, 1 + segment, 1 + (segment + 1) % segments])
    total_rings = rings + 2
    for ring in range(1, total_rings):
        start, nxt = 1 + (ring - 1) * segments, 1 + ring * segments
        for segment in range(segments):
            a, b = start + segment, start + (segment + 1) % segments
            c, d = nxt + segment, nxt + (segment + 1) % segments
            faces.append([a, c, d])
            faces.append([a, d, b])
    vertices = np.asarray(vertices, dtype=np.float64)
    faces = np.asarray(faces, dtype=np.int64)
    if hole_deg > 0:
        polar = np.degrees(np.arccos(np.clip(vertices[:, 2] / radius, -1, 1)))
        keep = ~((polar < hole_deg) & (vertices[:, 2] > 0))
        faces = meshutil.keep_faces_with_vertices(faces, keep)
        vertices, faces = meshutil.compact(vertices, faces)[:2]
    color = np.tile([200, 30, 30], (len(vertices), 1)).astype(np.uint8)
    if colors == "split":
        color[vertices[:, 0] >= 0] = [30, 30, 200]
    color[vertices[:, 2] <= 0] = [128, 128, 128]
    return PlyMesh(vertices, faces, color)


def write_case(tmp_path: Path, mesh: PlyMesh, **overrides) -> tuple[Path, Path, Path, Path]:
    """Scrive raw.ply e params.json (contorno quadrato della regione estesa) e restituisce i percorsi."""
    raw = tmp_path / "raw.ply"
    write_ply(raw, mesh)
    half = RADIUS + MARGIN
    params = {
        "cutHeightMm": 1.5, "voxelMm": 0.4, "poissonDepth": None, "targetTriangles": 5000, "maxTriangles": 8000,
        "smoothingIterations": 0, "corrections": [],
        "contour": [[[-half, -half], [half, -half], [half, half], [-half, half]]],
    }
    params.update(overrides)
    params_path = tmp_path / "params.json"
    params_path.write_text(json.dumps(params), encoding="utf-8")
    return raw, params_path, tmp_path / "recon.ply", tmp_path / "metrics.json"


def run(tmp_path: Path, mesh: PlyMesh, **overrides) -> tuple[dict, PlyMesh]:
    raw, params_path, recon, metrics_path = write_case(tmp_path, mesh, **overrides)
    metrics = reconstruct(raw, Params.load(params_path), recon, metrics_path)
    assert json.loads(metrics_path.read_text(encoding="utf-8")) == json.loads(json.dumps(metrics))
    return metrics, read_ply(recon)


def test_open_hemisphere_becomes_closed_with_flat_base(tmp_path: Path) -> None:
    """Semisfera aperta: risultato chiuso, quota minima 0, misure entro 1 mm, triangoli entro il massimo."""
    metrics, recon = run(tmp_path, hemisphere_on_panel())
    assert metrics["checksPassed"], metrics["failedChecks"]
    assert meshutil.is_closed_and_consistent(recon.faces)
    assert meshutil.signed_volume(recon.vertices, recon.faces) > 0
    assert abs(recon.vertices[:, 2].min()) <= 0.001
    assert len(recon.faces) <= 8000
    size = recon.vertices.max(axis=0) - recon.vertices.min(axis=0)
    assert abs(size[0] - 2 * RADIUS) <= 1.0, size
    assert abs(size[1] - 2 * RADIUS) <= 1.0, size
    assert abs(size[2] - RADIUS) <= 1.0, size
    expected_volume = 2 / 3 * np.pi * RADIUS ** 3
    assert abs(metrics["volumeMm3"] / expected_volume - 1) < 0.08
    assert metrics["reconstructedAreaRatio"] < 0.05
    # Base piatta: i vertici a Z = 0 formano un disco di raggio vicino a quello della presa.
    base = recon.vertices[recon.vertices[:, 2] == 0]
    assert np.linalg.norm(base[:, :2], axis=1).max() == pytest.approx(RADIUS, abs=1.0)


def test_hole_is_closed_and_counted_as_reconstructed(tmp_path: Path) -> None:
    """Semisfera con un buco in cima: buco chiuso e reconstructedAreaRatio coerente con l'area del buco."""
    hole_deg = 30.0
    metrics, recon = run(tmp_path, hemisphere_on_panel(hole_deg=hole_deg))
    assert metrics["checks"]["closedAndConsistent"]
    assert metrics["openBoundaries"]["count"] == 1
    assert metrics["openBoundaries"]["maxPerimeterMm"] == pytest.approx(2 * np.pi * RADIUS * np.sin(np.radians(hole_deg)), rel=0.1)
    expected = 1 - np.cos(np.radians(hole_deg))  # area della calotta / area della semisfera
    ratio = metrics["reconstructedAreaRatio"]
    assert ratio > 0
    assert 0.5 * expected < ratio < 1.6 * expected, (ratio, expected)
    # La sommità è ricostruita, non lasciata aperta.
    assert recon.vertices[:, 2].max() > RADIUS - 3


def test_fill_correction_marks_zone_as_reconstructed(tmp_path: Path) -> None:
    """Correzione "riempi": i vertici nella zona indicata risultano ricostruiti."""
    baseline_dir = tmp_path / "base"
    baseline_dir.mkdir()
    baseline, _ = run(baseline_dir, hemisphere_on_panel())
    center = [RADIUS * np.sin(np.radians(45)), 0.0, RADIUS * np.cos(np.radians(45))]
    corrected_dir = tmp_path / "fill"
    corrected_dir.mkdir()
    metrics, recon = run(corrected_dir, hemisphere_on_panel(), corrections=[{"center": center, "radiusMm": 6.0, "mode": "fill"}])
    assert metrics["checksPassed"], metrics["failedChecks"]
    near = np.linalg.norm(recon.vertices - np.asarray(center), axis=1) < 3.0
    assert near.any()
    assert recon.extra["reconstructed"][near].mean() > 0.8
    assert metrics["reconstructedAreaRatio"] > baseline["reconstructedAreaRatio"] + 0.01


def test_two_color_mesh_stays_two_colored(tmp_path: Path) -> None:
    """Trasferimento dei colori: una mesh a due colori resta a due colori."""
    metrics, recon = run(tmp_path, hemisphere_on_panel(colors="split"))
    colors = recon.colors.astype(int)
    upper = recon.vertices[:, 2] > 3
    left = upper & (recon.vertices[:, 0] < -2)
    right = upper & (recon.vertices[:, 0] > 2)
    assert np.mean(colors[left, 0] > colors[left, 2] + 100) > 0.95
    assert np.mean(colors[right, 2] > colors[right, 0] + 100) > 0.95
    assert len(metrics["meanColorLinear"]) == 3


def test_failed_check_exits_with_2_and_writes_metrics(tmp_path: Path) -> None:
    """Con un massimo di triangoli irraggiungibile: codice di uscita 2, mesh scritta, metrics.json compilato."""
    raw, params_path, recon, metrics_path = write_case(tmp_path, hemisphere_on_panel(), maxTriangles=100)
    result = subprocess.run(
        [sys.executable, "-m", "holds_worker", "reconstruct", "--input", str(raw), "--params", str(params_path),
         "--output", str(recon), "--metrics", str(metrics_path)],
        cwd=WORKER_DIR, capture_output=True, text=True, encoding="utf-8", check=False,
    )
    assert result.returncode == EXIT_CHECKS_FAILED, result.stderr
    assert recon.exists()
    metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
    assert metrics["checksPassed"] is False
    assert "triangleCountWithinMax" in metrics["failedChecks"]
    assert metrics["triangles"] > 100
    # Avanzamento: una riga JSON per aggiornamento, con frazione e messaggio.
    lines = [json.loads(line) for line in result.stdout.splitlines() if line.strip()]
    assert lines and all({"progress", "message"} <= set(line) for line in lines)
    assert lines[-1]["progress"] == 1.0


def test_success_exits_with_0(tmp_path: Path) -> None:
    """Contratto: codice 0 quando le verifiche passano."""
    raw, params_path, recon, metrics_path = write_case(tmp_path, hemisphere_on_panel(rings=20, segments=60))
    result = subprocess.run(
        [sys.executable, "-m", "holds_worker", "reconstruct", "--input", str(raw), "--params", str(params_path),
         "--output", str(recon), "--metrics", str(metrics_path)],
        cwd=WORKER_DIR, capture_output=True, text=True, encoding="utf-8", check=False,
    )
    assert result.returncode == EXIT_OK, result.stderr
    assert json.loads(metrics_path.read_text(encoding="utf-8"))["checksPassed"] is True
