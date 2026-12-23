"""Lettura minima dei dati EXIF di una foto JPEG (solo i campi utili alla camera), senza dipendenze esterne."""

from __future__ import annotations

import struct
from pathlib import Path

_TAGS_IFD0 = {0x010F: "make", 0x0110: "model", 0x0112: "orientation"}
_TAGS_EXIF = {
    0x920A: "focalLengthMm",
    0xA405: "focalLength35mm",
    0xA20E: "focalPlaneXResolution",
    0xA20F: "focalPlaneYResolution",
    0xA210: "focalPlaneResolutionUnit",
    0xA002: "pixelXDimension",
    0xA003: "pixelYDimension",
    0xA434: "lensModel",
    0x9003: "dateTimeOriginal",
}
_TYPE_SIZES = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8}
_UNIT_MM = {2: 25.4, 3: 10.0, 4: 1.0, 5: 0.001}
"""Millimetri per unità di ``FocalPlaneResolutionUnit`` (2 pollice, 3 cm, 4 mm, 5 µm)."""


def _app1_payload(data: bytes) -> bytes | None:
    if not data.startswith(b"\xff\xd8"):
        return None
    position = 2
    while position + 4 <= len(data):
        if data[position] != 0xFF:
            return None
        marker = data[position + 1]
        if marker in (0xD9, 0xDA):  # fine immagine o inizio dei dati compressi
            return None
        length = struct.unpack(">H", data[position + 2:position + 4])[0]
        segment = data[position + 4:position + 2 + length]
        if marker == 0xE1 and segment.startswith(b"Exif\x00\x00"):
            return segment[6:]
        position += 2 + length
    return None


def _read_ifd(tiff: bytes, offset: int, endian: str, names: dict[int, str]) -> tuple[dict, int | None]:
    values: dict = {}
    exif_pointer = None
    if offset + 2 > len(tiff):
        return values, None
    count = struct.unpack(endian + "H", tiff[offset:offset + 2])[0]
    for k in range(count):
        entry = offset + 2 + 12 * k
        if entry + 12 > len(tiff):
            break
        tag, kind, number = struct.unpack(endian + "HHI", tiff[entry:entry + 8])
        size = _TYPE_SIZES.get(kind, 1) * number
        raw = tiff[entry + 8:entry + 12] if size <= 4 else None
        if raw is None:
            pointer = struct.unpack(endian + "I", tiff[entry + 8:entry + 12])[0]
            raw = tiff[pointer:pointer + size]
        if tag == 0x8769:
            exif_pointer = struct.unpack(endian + "I", tiff[entry + 8:entry + 12])[0]
            continue
        name = names.get(tag)
        if name is None or len(raw) < min(size, _TYPE_SIZES.get(kind, 1)):
            continue
        try:
            if kind == 2:
                values[name] = raw.split(b"\x00", 1)[0].decode("utf-8", "replace").strip()
            elif kind == 3:
                values[name] = struct.unpack(endian + "H", raw[:2])[0]
            elif kind == 4:
                values[name] = struct.unpack(endian + "I", raw[:4])[0]
            elif kind in (5, 10):
                numerator, denominator = struct.unpack(endian + ("II" if kind == 5 else "ii"), raw[:8])
                if denominator != 0:
                    values[name] = numerator / denominator
        except struct.error:
            continue
    return values, exif_pointer


def read_exif(path: str | Path) -> dict:
    """Campi EXIF utili (vuoto se il file non è un JPEG con EXIF o i dati sono illeggibili)."""
    try:
        with open(path, "rb") as handle:
            head = handle.read(256 * 1024)
        payload = _app1_payload(head)
        if payload is None or len(payload) < 8:
            return {}
        endian = "<" if payload[:2] == b"II" else ">" if payload[:2] == b"MM" else None
        if endian is None:
            return {}
        first = struct.unpack(endian + "I", payload[4:8])[0]
        values, pointer = _read_ifd(payload, first, endian, _TAGS_IFD0)
        if pointer:
            extra, _ = _read_ifd(payload, pointer, endian, _TAGS_EXIF)
            values.update(extra)
        return values
    except (OSError, struct.error, ValueError):
        return {}


def focal_length_pixels(exif: dict, width: int, height: int) -> tuple[float | None, str]:
    """Lunghezza focale in pixel dell'immagine (già orientata, lato lungo ``max(width, height)``) e fonte.

    Dalla focale in mm per la risoluzione del piano focale (pixel per mm del sensore, riscalata se l'immagine è
    stata ridotta rispetto a ``PixelXDimension``), altrimenti dalla focale equivalente 35 mm; ``None`` se mancano."""
    focal = exif.get("focalLengthMm")
    resolution = exif.get("focalPlaneXResolution")
    unit = _UNIT_MM.get(int(exif.get("focalPlaneResolutionUnit", 2)))
    long_side = max(width, height)
    if focal and resolution and unit:
        pixels_per_mm = resolution / unit
        original = exif.get("pixelXDimension")
        original_long = max(original or 0, exif.get("pixelYDimension") or 0)
        scale = long_side / original_long if original_long else 1.0
        return float(focal) * pixels_per_mm * scale, "exif: focale e risoluzione del sensore"
    equivalent = exif.get("focalLength35mm")
    if equivalent:
        return float(equivalent) / 36.0 * long_side, "exif: focale equivalente 35 mm"
    return None, "nessun dato EXIF sulla focale"
