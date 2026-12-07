"""Lettura e scrittura di file PLY binari little-endian con NumPy.

Il formato letto è quello di ``raw.ply`` scritto da C# (posizioni float32, colore uint8,
facce ``list uchar int``); sono accettati anche float64, altri tipi interi e il formato ASCII.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

_PLY_TYPES: dict[str, str] = {
    "char": "i1", "int8": "i1", "uchar": "u1", "uint8": "u1",
    "short": "<i2", "int16": "<i2", "ushort": "<u2", "uint16": "<u2",
    "int": "<i4", "int32": "<i4", "uint": "<u4", "uint32": "<u4",
    "float": "<f4", "float32": "<f4", "double": "<f8", "float64": "<f8",
}


@dataclass
class PlyMesh:
    """Mesh triangolare: posizioni (N×3 float64), facce (M×3 int64), colori sRGB (N×3 uint8) facoltativi."""

    vertices: np.ndarray
    faces: np.ndarray
    colors: np.ndarray | None = None
    extra: dict[str, np.ndarray] = field(default_factory=dict)


class PlyError(ValueError):
    """File PLY non valido o non supportato."""


def _read_header(handle) -> tuple[str, list[tuple[str, int, list[tuple]]]]:
    first = handle.readline()
    if first.strip() != b"ply":
        raise PlyError("non è un file PLY")
    fmt = ""
    elements: list[tuple[str, int, list[tuple]]] = []
    while True:
        line = handle.readline()
        if not line:
            raise PlyError("intestazione PLY incompleta")
        parts = line.decode("ascii", errors="replace").split()
        if not parts or parts[0] in ("comment", "obj_info"):
            continue
        if parts[0] == "end_header":
            break
        if parts[0] == "format":
            fmt = parts[1]
        elif parts[0] == "element":
            elements.append((parts[1], int(parts[2]), []))
        elif parts[0] == "property":
            if parts[1] == "list":
                elements[-1][2].append(("list", parts[4], parts[2], parts[3]))
            else:
                elements[-1][2].append(("scalar", parts[2], parts[1]))
    if fmt not in ("binary_little_endian", "ascii"):
        raise PlyError(f"formato PLY '{fmt}' non supportato")
    return fmt, elements


def read_ply(path: str | Path) -> PlyMesh:
    """Legge un PLY; i poligoni con più di tre vertici vengono divisi a ventaglio."""
    with open(path, "rb") as handle:
        fmt, elements = _read_header(handle)
        if fmt == "ascii":
            return _read_ascii(handle, elements)
        vertices = None
        colors = None
        faces = np.zeros((0, 3), dtype=np.int64)
        extra: dict[str, np.ndarray] = {}
        for name, count, properties in elements:
            if all(kind == "scalar" for kind, *_ in properties):
                dtype = np.dtype([(prop[1], _PLY_TYPES[prop[2]]) for prop in properties])
                data = np.frombuffer(handle.read(dtype.itemsize * count), dtype=dtype, count=count)
                if name == "vertex":
                    vertices = np.stack([data["x"], data["y"], data["z"]], axis=1).astype(np.float64)
                    if all(channel in data.dtype.names for channel in ("red", "green", "blue")):
                        rgb = np.stack([data["red"], data["green"], data["blue"]], axis=1)
                        if rgb.dtype.kind == "f":
                            rgb = np.clip(np.round(rgb * 255), 0, 255)
                        colors = rgb.astype(np.uint8)
                    for prop in properties:
                        if prop[1] not in ("x", "y", "z", "red", "green", "blue", "alpha", "nx", "ny", "nz"):
                            extra[prop[1]] = np.array(data[prop[1]])
                continue
            if name == "face" and len(properties) == 1 and properties[0][0] == "list":
                _, _, count_type, index_type = properties[0]
                count_dtype = np.dtype(_PLY_TYPES[count_type])
                index_dtype = np.dtype(_PLY_TYPES[index_type])
                # Caso rapido: tutti triangoli.
                record = np.dtype([("n", count_dtype), ("i", index_dtype, (3,))])
                position = handle.tell()
                raw = handle.read(record.itemsize * count)
                data = np.frombuffer(raw, dtype=record, count=count) if len(raw) == record.itemsize * count else None
                if data is not None and np.all(data["n"] == 3):
                    faces = data["i"].astype(np.int64)
                    continue
                handle.seek(position)
                faces = _read_polygons(handle, count, count_dtype, index_dtype)
                continue
            # Elemento generico: lettura e scarto.
            for _ in range(count):
                for prop in properties:
                    if prop[0] == "scalar":
                        handle.read(np.dtype(_PLY_TYPES[prop[2]]).itemsize)
                    else:
                        n = int(np.frombuffer(handle.read(np.dtype(_PLY_TYPES[prop[2]]).itemsize), dtype=_PLY_TYPES[prop[2]])[0])
                        handle.read(n * np.dtype(_PLY_TYPES[prop[3]]).itemsize)
    if vertices is None:
        raise PlyError("elemento 'vertex' assente")
    if len(faces) and (faces.min() < 0 or faces.max() >= len(vertices)):
        raise PlyError("indice di vertice fuori intervallo")
    return PlyMesh(vertices, faces, colors, extra)


def _read_polygons(handle, count: int, count_dtype: np.dtype, index_dtype: np.dtype) -> np.ndarray:
    triangles: list[list[int]] = []
    for _ in range(count):
        n = int(np.frombuffer(handle.read(count_dtype.itemsize), dtype=count_dtype)[0])
        polygon = np.frombuffer(handle.read(n * index_dtype.itemsize), dtype=index_dtype)
        for k in range(1, n - 1):
            triangles.append([int(polygon[0]), int(polygon[k]), int(polygon[k + 1])])
    return np.asarray(triangles, dtype=np.int64).reshape(-1, 3)


def _read_ascii(handle, elements) -> PlyMesh:
    tokens = handle.read().decode("ascii").split()
    position = 0
    vertices = None
    colors = None
    faces: list[list[int]] = []
    for name, count, properties in elements:
        rows = []
        for _ in range(count):
            row: dict[str, object] = {}
            for prop in properties:
                if prop[0] == "scalar":
                    row[prop[1]] = float(tokens[position])
                    position += 1
                else:
                    n = int(float(tokens[position]))
                    position += 1
                    row[prop[1]] = [int(float(value)) for value in tokens[position:position + n]]
                    position += n
            rows.append(row)
        if name == "vertex":
            vertices = np.array([[row["x"], row["y"], row["z"]] for row in rows], dtype=np.float64).reshape(-1, 3)
            if rows and "red" in rows[0]:
                colors = np.array([[row["red"], row["green"], row["blue"]] for row in rows]).astype(np.uint8)
        elif name == "face":
            for row in rows:
                polygon = row.get("vertex_indices") or row.get("vertex_index") or []
                for k in range(1, len(polygon) - 1):
                    faces.append([polygon[0], polygon[k], polygon[k + 1]])
    if vertices is None:
        raise PlyError("elemento 'vertex' assente")
    return PlyMesh(vertices, np.asarray(faces, dtype=np.int64).reshape(-1, 3), colors)


def write_ply(path: str | Path, mesh: PlyMesh, comment: str | None = None) -> None:
    """Scrive un PLY binario: posizioni float32, colore uint8, proprietà extra uint8, facce ``list uchar int``."""
    vertices = np.asarray(mesh.vertices, dtype=np.float32)
    faces = np.asarray(mesh.faces, dtype=np.int32).reshape(-1, 3)
    fields = [("x", "<f4"), ("y", "<f4"), ("z", "<f4")]
    if mesh.colors is not None:
        fields += [("red", "u1"), ("green", "u1"), ("blue", "u1")]
    extra_names = list(mesh.extra.keys())
    fields += [(name, "u1") for name in extra_names]
    data = np.zeros(len(vertices), dtype=np.dtype(fields))
    data["x"], data["y"], data["z"] = vertices[:, 0], vertices[:, 1], vertices[:, 2]
    if mesh.colors is not None:
        data["red"], data["green"], data["blue"] = mesh.colors[:, 0], mesh.colors[:, 1], mesh.colors[:, 2]
    for name in extra_names:
        data[name] = np.asarray(mesh.extra[name], dtype=np.uint8)
    face_data = np.zeros(len(faces), dtype=np.dtype([("n", "u1"), ("i", "<i4", (3,))]))
    face_data["n"] = 3
    face_data["i"] = faces
    header = ["ply", "format binary_little_endian 1.0"]
    if comment:
        header.append("comment " + comment.replace("\n", " "))
    header.append(f"element vertex {len(vertices)}")
    header += ["property float x", "property float y", "property float z"]
    if mesh.colors is not None:
        header += ["property uchar red", "property uchar green", "property uchar blue"]
    header += [f"property uchar {name}" for name in extra_names]
    header += [f"element face {len(faces)}", "property list uchar int vertex_indices", "end_header"]
    temporary = Path(str(path) + ".tmp")
    with open(temporary, "wb") as handle:
        handle.write(("\n".join(header) + "\n").encode("ascii"))
        handle.write(data.tobytes())
        handle.write(face_data.tobytes())
    temporary.replace(path)
