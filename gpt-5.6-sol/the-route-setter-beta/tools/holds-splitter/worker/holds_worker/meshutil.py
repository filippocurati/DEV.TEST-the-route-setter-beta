"""Funzioni geometriche in NumPy/SciPy sulle mesh triangolari indicizzate."""

from __future__ import annotations

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


def face_normals_raw(vertices: np.ndarray, faces: np.ndarray) -> np.ndarray:
    """Normali dei triangoli non normalizzate (lunghezza = 2 × area)."""
    a = vertices[faces[:, 0]]
    return np.cross(vertices[faces[:, 1]] - a, vertices[faces[:, 2]] - a)


def face_areas(vertices: np.ndarray, faces: np.ndarray) -> np.ndarray:
    """Aree dei triangoli."""
    return 0.5 * np.linalg.norm(face_normals_raw(vertices, faces), axis=1)


def vertex_normals(vertices: np.ndarray, faces: np.ndarray) -> np.ndarray:
    """Normali per vertice pesate per l'area, normalizzate (vertici isolati: +Z)."""
    raw = face_normals_raw(vertices, faces)
    normals = np.zeros_like(vertices)
    for k in range(3):
        np.add.at(normals, faces[:, k], raw)
    length = np.linalg.norm(normals, axis=1)
    normals[length == 0] = (0.0, 0.0, 1.0)
    length[length == 0] = 1.0
    return normals / length[:, None]


def compact(vertices: np.ndarray, faces: np.ndarray, *arrays: np.ndarray | None):
    """Rimuove i vertici non referenziati e rinumera le facce; applica lo stesso filtro agli array per vertice."""
    used = np.zeros(len(vertices), dtype=bool)
    used[faces.ravel()] = True
    remap = -np.ones(len(vertices), dtype=np.int64)
    remap[used] = np.arange(int(used.sum()))
    result = [vertices[used], remap[faces]]
    result += [None if array is None else array[used] for array in arrays]
    return tuple(result)


def keep_faces_with_vertices(faces: np.ndarray, keep: np.ndarray) -> np.ndarray:
    """Facce i cui tre vertici sono tutti da tenere."""
    return faces[keep[faces].all(axis=1)]


def face_components(faces: np.ndarray, vertex_count: int) -> np.ndarray:
    """Componente connessa (per vertici condivisi) di ogni faccia."""
    if len(faces) == 0:
        return np.zeros(0, dtype=np.int64)
    rows = np.concatenate([faces[:, 0], faces[:, 1], faces[:, 2]])
    cols = np.concatenate([faces[:, 1], faces[:, 2], faces[:, 0]])
    graph = coo_matrix((np.ones(len(rows), dtype=np.int8), (rows, cols)), shape=(vertex_count, vertex_count))
    _, labels = connected_components(graph, directed=False)
    return labels[faces[:, 0]]


def directed_edges(faces: np.ndarray) -> np.ndarray:
    """Spigoli orientati (a, b) di tutti i triangoli."""
    return np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])


def is_closed_and_consistent(faces: np.ndarray) -> bool:
    """Vero se ogni spigolo è condiviso da esattamente due triangoli con verso opposto."""
    if len(faces) == 0:
        return False
    edges = directed_edges(faces).astype(np.int64)
    if np.any(edges[:, 0] == edges[:, 1]):
        return False
    base = int(edges.max()) + 1
    keys = edges[:, 0] * base + edges[:, 1]
    unique, counts = np.unique(keys, return_counts=True)
    if np.any(counts != 1):
        return False
    reverse = edges[:, 1] * base + edges[:, 0]
    return bool(np.all(np.isin(reverse, unique)))


def signed_volume(vertices: np.ndarray, faces: np.ndarray) -> float:
    """Volume con segno (positivo con normali verso l'esterno)."""
    a, b, c = vertices[faces[:, 0]], vertices[faces[:, 1]], vertices[faces[:, 2]]
    return float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum() / 6.0)


def boundary_loops(faces: np.ndarray) -> list[np.ndarray]:
    """Anelli di bordo (spigoli usati da un solo triangolo), come sequenze di vertici."""
    if len(faces) == 0:
        return []
    edges = directed_edges(faces).astype(np.int64)
    base = int(edges.max()) + 1
    undirected = np.sort(edges, axis=1)
    keys = undirected[:, 0] * base + undirected[:, 1]
    unique, inverse, counts = np.unique(keys, return_inverse=True, return_counts=True)
    boundary = edges[counts[inverse] == 1]
    following: dict[int, list[int]] = {}
    for a, b in boundary:
        following.setdefault(int(a), []).append(int(b))
    loops: list[np.ndarray] = []
    while following:
        start = next(iter(following))
        loop = [start]
        current = start
        while True:
            nexts = following.get(current)
            if not nexts:
                break
            nxt = nexts.pop()
            if not nexts:
                del following[current]
            current = nxt
            if current == start:
                break
            loop.append(current)
            if len(loop) > len(boundary) + 1:
                break
        loops.append(np.asarray(loop, dtype=np.int64))
    return loops


def loop_perimeter(vertices: np.ndarray, loop: np.ndarray) -> float:
    """Perimetro di un anello chiuso."""
    points = vertices[loop]
    return float(np.linalg.norm(points - np.roll(points, -1, axis=0), axis=1).sum())


def sample_surface(vertices: np.ndarray, faces: np.ndarray, colors: np.ndarray | None, spacing: float,
                   max_points: int = 5_000_000, seed: int = 7) -> tuple[np.ndarray, np.ndarray | None, np.ndarray]:
    """Punti della superficie: tutti i vertici più campioni casuali sui triangoli con spigoli più lunghi di ``spacing``.

    Restituisce posizioni, colori (interpolati, float 0–255) e normali dei triangoli di provenienza
    (per i vertici: normali per vertice).
    """
    points = [vertices]
    point_colors = [colors.astype(np.float64)] if colors is not None else None
    normals = [vertex_normals(vertices, faces)]
    if len(faces):
        a, b, c = vertices[faces[:, 0]], vertices[faces[:, 1]], vertices[faces[:, 2]]
        longest = np.maximum.reduce([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1), np.linalg.norm(a - c, axis=1)])
        areas = face_areas(vertices, faces)
        big = np.nonzero(longest > spacing)[0]
        if len(big):
            counts = np.ceil(areas[big] / (spacing * spacing)).astype(np.int64)
            budget = max(0, max_points - len(vertices))
            if counts.sum() > budget and counts.sum() > 0:
                counts = np.floor(counts * (budget / counts.sum())).astype(np.int64)
            owner = np.repeat(big, counts)
            if len(owner):
                rng = np.random.default_rng(seed)
                u = rng.random(len(owner))
                v = rng.random(len(owner))
                flip = u + v > 1
                u[flip], v[flip] = 1 - u[flip], 1 - v[flip]
                w = 1 - u - v
                tri = faces[owner]
                samples = w[:, None] * vertices[tri[:, 0]] + u[:, None] * vertices[tri[:, 1]] + v[:, None] * vertices[tri[:, 2]]
                points.append(samples)
                face_normal = face_normals_raw(vertices, faces[owner])
                length = np.linalg.norm(face_normal, axis=1)
                length[length == 0] = 1
                normals.append(face_normal / length[:, None])
                if point_colors is not None:
                    col = colors.astype(np.float64)
                    point_colors.append(w[:, None] * col[tri[:, 0]] + u[:, None] * col[tri[:, 1]] + v[:, None] * col[tri[:, 2]])
    return (np.concatenate(points), None if point_colors is None else np.concatenate(point_colors), np.concatenate(normals))


def voxel_reduce(points: np.ndarray, normals: np.ndarray, voxel: float) -> tuple[np.ndarray, np.ndarray]:
    """Riduzione a griglia: un punto per cella (media delle posizioni) con la normale media rinormalizzata."""
    keys = np.floor(points / voxel).astype(np.int64)
    keys -= keys.min(axis=0)
    span = keys.max(axis=0) + 1
    flat = (keys[:, 0] * span[1] + keys[:, 1]) * span[2] + keys[:, 2]
    unique, inverse = np.unique(flat, return_inverse=True)
    count = np.bincount(inverse, minlength=len(unique)).astype(np.float64)
    reduced = np.stack([np.bincount(inverse, weights=points[:, k], minlength=len(unique)) for k in range(3)], axis=1) / count[:, None]
    summed = np.stack([np.bincount(inverse, weights=normals[:, k], minlength=len(unique)) for k in range(3)], axis=1)
    length = np.linalg.norm(summed, axis=1)
    valid = length > 1e-9
    summed[valid] /= length[valid, None]
    return reduced[valid], summed[valid]


def points_in_polygons(x: np.ndarray, y: np.ndarray, polygons: list[np.ndarray]) -> np.ndarray:
    """Regola pari-dispari su più poligoni (esterni e buchi)."""
    inside = np.zeros(x.shape, dtype=bool)
    for polygon in polygons:
        px, py = polygon[:, 0], polygon[:, 1]
        qx, qy = np.roll(px, 1), np.roll(py, 1)
        for ax, ay, bx, by in zip(px, py, qx, qy):
            if ay == by:
                continue
            crosses = (ay > y) != (by > y)
            xcross = (bx - ax) * (y - ay) / (by - ay) + ax
            inside ^= crosses & (x < xcross)
    return inside
