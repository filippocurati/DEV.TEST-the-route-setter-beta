"""Verifica di fase 0: filtri PyMeshLab necessari al §6.8, eseguiti davvero sulla versione installata.

Ogni test applica un filtro a una mesh sintetica piccola e ne controlla l'effetto,
così un cambio di versione che rinomina un filtro o un parametro fa fallire i test.
"""

from __future__ import annotations

import numpy as np
import pymeshlab
import pytest


def _hemisphere(radius: float = 10.0, rings: int = 24, segments: int = 48) -> tuple[np.ndarray, np.ndarray]:
    """Semisfera aperta alla base (Z >= 0), in millimetri, triangoli orientati verso l'esterno."""
    vertices = [[0.0, 0.0, radius]]
    for ring in range(1, rings + 1):
        polar = (np.pi / 2) * ring / rings
        for segment in range(segments):
            azimuth = 2 * np.pi * segment / segments
            vertices.append([
                radius * np.sin(polar) * np.cos(azimuth),
                radius * np.sin(polar) * np.sin(azimuth),
                radius * np.cos(polar),
            ])
    faces = []
    for segment in range(segments):
        faces.append([0, 1 + segment, 1 + (segment + 1) % segments])
    for ring in range(1, rings):
        start, next_start = 1 + (ring - 1) * segments, 1 + ring * segments
        for segment in range(segments):
            a, b = start + segment, start + (segment + 1) % segments
            c, d = next_start + segment, next_start + (segment + 1) % segments
            faces.append([a, c, d])
            faces.append([a, d, b])
    return np.asarray(vertices, dtype=np.float64), np.asarray(faces, dtype=np.int32)


def _mesh_set(vertices: np.ndarray, faces: np.ndarray, colors: np.ndarray | None = None) -> pymeshlab.MeshSet:
    """Crea un MeshSet con una sola mesh."""
    if colors is None:
        colors = np.tile([0.8, 0.2, 0.2, 1.0], (len(vertices), 1))
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(vertex_matrix=vertices, face_matrix=faces, v_color_matrix=colors), "raw")
    return ms


@pytest.fixture()
def hemisphere() -> pymeshlab.MeshSet:
    """Semisfera di raggio 10 mm aperta alla base."""
    return _mesh_set(*_hemisphere())


def test_installed_version() -> None:
    """Versione fissata in requirements.txt."""
    import importlib.metadata

    assert importlib.metadata.version("pymeshlab") == "2025.7.post1"


def test_select_and_delete_vertices_by_condition(hemisphere: pymeshlab.MeshSet) -> None:
    """Passi 1 e 3: selezione per condizione su coordinate e eliminazione di vertici e facce incidenti."""
    ms = hemisphere
    before = ms.current_mesh().vertex_number()
    ms.compute_selection_by_condition_per_vertex(condselect="z < 1.5")
    assert ms.current_mesh().selected_vertex_number() > 0
    ms.meshing_remove_selected_vertices()
    mesh = ms.current_mesh()
    assert mesh.vertex_number() < before
    assert mesh.vertex_matrix()[:, 2].min() >= 1.5

    # Correzione "riempi": sfera di raggio r attorno a un centro, espressa come condizione.
    ms.compute_selection_by_condition_per_vertex(condselect="(x-0)^2 + (y-0)^2 + (z-10)^2 < 3^2")
    selected = ms.current_mesh().selected_vertex_number()
    assert selected > 0
    count = ms.current_mesh().vertex_number()
    ms.meshing_remove_selected_vertices()
    assert ms.current_mesh().vertex_number() == count - selected


def test_connected_components() -> None:
    """Passi 2 e 7: separazione in componenti connesse e rimozione delle componenti piccole."""
    vertices, faces = _hemisphere()
    small_vertices, small_faces = _hemisphere(radius=1.0, rings=4, segments=8)
    all_vertices = np.vstack([vertices, small_vertices + [30.0, 0.0, 0.0]])
    all_faces = np.vstack([faces, small_faces + len(vertices)])

    ms = _mesh_set(all_vertices, all_faces)
    ms.generate_splitting_by_connected_components(delete_source_mesh=False)
    # La mesh 0 resta la sorgente, seguono le componenti.
    assert ms.mesh_number() == 3

    ms = _mesh_set(all_vertices, all_faces)
    ms.meshing_remove_connected_component_by_face_number(mincomponentsize=100, removeunref=True)
    assert ms.current_mesh().face_number() == len(faces)

    ms = _mesh_set(all_vertices, all_faces)
    ms.meshing_remove_connected_component_by_diameter(mincomponentdiag=pymeshlab.PureValue(5.0), removeunref=True)
    assert ms.current_mesh().face_number() == len(faces)

    ms = _mesh_set(all_vertices, all_faces)
    ms.compute_selection_by_small_disconnected_components_per_face(nbfaceratio=0.1, nonclosedonly=False)
    assert ms.current_mesh().selected_face_number() == len(small_faces)


def test_normals_point_cloud_and_screened_poisson(hemisphere: pymeshlab.MeshSet) -> None:
    """Passi 4–6: normali, riduzione a griglia della nuvola, Poisson schermata."""
    ms = hemisphere
    ms.compute_normal_per_face()
    ms.compute_normal_per_vertex(weightmode="By Angle")
    normals = ms.current_mesh().vertex_normal_matrix()
    positions = ms.current_mesh().vertex_matrix()
    # Normali verso l'esterno della semisfera.
    assert np.mean(np.einsum("ij,ij->i", normals, positions)) > 0

    # Riduzione a griglia: un punto per cella di lato voxelMm. Esito verificato in 2025.7.post1:
    # il colore NON viene conservato (has_vertex_color() è False) e con "Average" le normali
    # sono sommate, non normalizzate: vanno rinormalizzate.
    ms.generate_sampling_clustered_vertex(threshold=pymeshlab.PureValue(0.4), sampling="Average", selected=False)
    cloud = ms.current_mesh()
    assert cloud.face_number() == 0
    assert 0 < cloud.vertex_number() <= positions.shape[0]
    assert not cloud.has_vertex_color()
    lengths = np.linalg.norm(cloud.vertex_normal_matrix(), axis=1)
    assert lengths.max() > 1.5

    # Alternativa che conserva colore e normali unitarie: campionamento a disco di Poisson.
    ms_disk = _mesh_set(*_hemisphere())
    ms_disk.compute_normal_per_vertex()
    ms_disk.generate_simplified_point_cloud(samplenum=500, radius=pymeshlab.PureValue(0.4))
    disk = ms_disk.current_mesh()
    assert disk.face_number() == 0
    assert disk.has_vertex_color()
    assert np.allclose(np.linalg.norm(disk.vertex_normal_matrix(), axis=1), 1.0)

    normals_cloud = cloud.vertex_normal_matrix() / lengths[:, None]

    # Punti della base con normale verso -Z, uniti alla nuvola.
    grid = np.arange(-9.5, 9.6, 0.5)
    gx, gy = np.meshgrid(grid, grid)
    inside = gx**2 + gy**2 < 9.5**2
    base = np.column_stack([gx[inside], gy[inside], np.zeros(inside.sum())])
    points = np.vstack([cloud.vertex_matrix(), base])
    point_normals = np.vstack([normals_cloud, np.tile([0.0, 0.0, -1.0], (len(base), 1))])
    ms.add_mesh(pymeshlab.Mesh(vertex_matrix=points, v_normals_matrix=point_normals), "cloud")

    # Alternativa per nuvole senza normali.
    ms_alt = pymeshlab.MeshSet()
    ms_alt.add_mesh(pymeshlab.Mesh(vertex_matrix=points))
    ms_alt.compute_normal_for_point_clouds(k=10, smoothiter=0, flipflag=False, viewpos=np.array([0.0, 0.0, 0.0]))
    assert ms_alt.current_mesh().vertex_normal_matrix().shape == points.shape

    ms.generate_surface_reconstruction_screened_poisson(depth=7, preclean=True)
    recon = ms.current_mesh()
    assert recon.face_number() > 1000
    geometric = ms.get_geometric_measures()
    assert geometric["mesh_volume"] > 0
    # Volume atteso della semisfera: 2/3·π·r³ ≈ 2094 mm³.
    assert geometric["mesh_volume"] == pytest.approx(2 / 3 * np.pi * 10**3, rel=0.1)


def test_cleanup_filters() -> None:
    """Passo 7: rimozione di facce nulle, duplicati, vertici non referenziati e vicini."""
    vertices, faces = _hemisphere()
    extra = np.vstack([vertices, [[100.0, 100.0, 100.0]], vertices[:1]])
    degenerate = np.vstack([faces, faces[:3], [[0, 0, 1]]])
    ms = _mesh_set(extra, degenerate)
    ms.meshing_remove_null_faces()
    ms.meshing_remove_duplicate_faces()
    ms.meshing_remove_duplicate_vertices()
    ms.meshing_remove_unreferenced_vertices()
    ms.meshing_merge_close_vertices(threshold=pymeshlab.PureValue(1e-4))
    mesh = ms.current_mesh()
    assert mesh.face_number() == len(faces)
    assert mesh.vertex_number() == len(vertices)


def test_quadric_decimation_preserving_topology() -> None:
    """Passo 8: decimazione quadrica a numero di triangoli dato, conservando la chiusura."""
    vertices, faces = _hemisphere(rings=60, segments=120)
    ms = _mesh_set(vertices, faces)
    ms.meshing_close_holes(maxholesize=1000)
    assert ms.get_topological_measures()["boundary_edges"] == 0
    ms.meshing_decimation_quadric_edge_collapse(
        targetfacenum=2000,
        preservetopology=True,
        preserveboundary=False,
        preservenormal=True,
        optimalplacement=True,
        planarquadric=True,
        qualitythr=0.3,
        autoclean=True,
    )
    assert ms.current_mesh().face_number() <= 2000
    assert ms.get_topological_measures()["boundary_edges"] == 0


def test_taubin_smoothing(hemisphere: pymeshlab.MeshSet) -> None:
    """Passo 9: levigatura Taubin, anche limitata a una zona.

    Esito verificato in 2025.7.post1: con ``selected=True`` la Taubin agisce sulle FACCE
    selezionate; la sola selezione di vertici non basta (vengono mossi tutti i vertici).
    Serve ``compute_selection_transfer_vertex_to_face`` dopo la selezione per condizione.
    """
    ms = hemisphere
    rng = np.random.default_rng(1)
    noisy = ms.current_mesh().vertex_matrix() + rng.normal(0, 0.2, ms.current_mesh().vertex_matrix().shape)
    ms = _mesh_set(noisy, ms.current_mesh().face_matrix())
    before = ms.current_mesh().vertex_matrix().copy()
    ms.compute_selection_by_condition_per_vertex(condselect="z > 5")
    assert ms.current_mesh().selected_face_number() == 0
    ms.compute_selection_transfer_vertex_to_face(inclusive=True)
    assert ms.current_mesh().selected_face_number() > 0
    ms.apply_coord_taubin_smoothing(lambda_=0.5, mu=-0.53, stepsmoothnum=10, selected=True)
    after = ms.current_mesh().vertex_matrix()
    moved = np.linalg.norm(after - before, axis=1) > 0
    assert moved[before[:, 2] > 6].mean() > 0.95
    assert not moved[before[:, 2] < 4].any()

    # Senza selezione di facce, selected=True muove comunque tutti i vertici.
    ms = _mesh_set(noisy, hemisphere.current_mesh().face_matrix())
    ms.compute_selection_by_condition_per_vertex(condselect="z > 5")
    ms.apply_coord_taubin_smoothing(lambda_=0.5, mu=-0.53, stepsmoothnum=10, selected=True)
    moved = np.linalg.norm(ms.current_mesh().vertex_matrix() - before, axis=1) > 0
    assert moved[before[:, 2] < 4].all()


def test_close_holes_and_measures() -> None:
    """Chiusura buchi e misure: bordi aperti, volume, ingombro, area."""
    vertices, faces = _hemisphere()
    ms = _mesh_set(vertices, faces)
    topological = ms.get_topological_measures()
    assert topological["boundary_edges"] == 48
    assert topological["connected_components_number"] == 1
    assert topological["is_mesh_two_manifold"]

    ms.meshing_close_holes(maxholesize=100, selected=False, newfaceselected=True, selfintersection=True)
    topological = ms.get_topological_measures()
    assert topological["boundary_edges"] == 0
    assert topological["number_holes"] == 0

    geometric = ms.get_geometric_measures()
    assert geometric["mesh_volume"] > 0
    assert geometric["surface_area"] > 0
    bbox = ms.current_mesh().bounding_box()
    assert bbox.min()[2] == pytest.approx(0.0)
    assert bbox.dim_x() == pytest.approx(20.0, abs=0.1)


def test_measure_keys_are_stable() -> None:
    """Chiavi restituite dalle due misure, usate in metrics.json."""
    vertices, faces = _hemisphere()
    ms = _mesh_set(vertices, faces)
    ms.meshing_close_holes(maxholesize=100)
    topological = ms.get_topological_measures()
    geometric = ms.get_geometric_measures()
    for key in [
        "vertices_number", "edges_number", "faces_number", "boundary_edges",
        "connected_components_number", "is_mesh_two_manifold", "number_holes", "genus",
        "non_two_manifold_edges", "non_two_manifold_vertices",
    ]:
        assert key in topological, key
    for key in ["bbox", "surface_area", "mesh_volume", "center_of_mass", "total_edge_length"]:
        assert key in geometric, key


def test_ply_float32_input_and_binary_output(tmp_path) -> None:
    """Formato di raw.ply (§6.7: posizioni float32, colore uint8) letto da PyMeshLab; scrittura binaria con colori.

    Esito verificato: ``save_current_mesh`` scrive le posizioni in double; i parametri usati sono
    ``binary``, ``save_vertex_color``, ``save_vertex_normal``, ``save_face_color``, ``save_wedge_texcoord``.
    """
    vertices, faces = _hemisphere()
    header = (
        "ply\nformat binary_little_endian 1.0\n"
        f"element vertex {len(vertices)}\n"
        "property float x\nproperty float y\nproperty float z\n"
        "property uchar red\nproperty uchar green\nproperty uchar blue\n"
        f"element face {len(faces)}\nproperty list uchar int vertex_indices\nend_header\n"
    )
    vertex_dtype = np.dtype([("p", "<f4", 3), ("c", "u1", 3)])
    vertex_data = np.zeros(len(vertices), dtype=vertex_dtype)
    vertex_data["p"] = vertices
    vertex_data["c"] = [200, 50, 10]
    face_dtype = np.dtype([("n", "u1"), ("i", "<i4", 3)])
    face_data = np.zeros(len(faces), dtype=face_dtype)
    face_data["n"] = 3
    face_data["i"] = faces
    raw = tmp_path / "raw.ply"
    raw.write_bytes(header.encode("ascii") + vertex_data.tobytes() + face_data.tobytes())

    ms = pymeshlab.MeshSet()
    ms.load_new_mesh(str(raw))
    mesh = ms.current_mesh()
    assert (mesh.vertex_number(), mesh.face_number()) == (len(vertices), len(faces))
    assert mesh.has_vertex_color()
    assert np.allclose(mesh.vertex_color_matrix()[0, :3] * 255, [200, 50, 10])
    assert np.array_equal(mesh.face_matrix(), faces)

    out = tmp_path / "recon.ply"
    ms.save_current_mesh(str(out), binary=True, save_vertex_color=True, save_vertex_normal=True,
                         save_face_color=False, save_wedge_texcoord=False)
    text_header = out.read_bytes().split(b"end_header")[0].decode("ascii")
    assert "binary_little_endian" in text_header
    assert "property uchar red" in text_header
    assert "property double x" in text_header
