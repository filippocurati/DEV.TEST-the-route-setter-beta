"""Riga di comando del worker.

Contratto con il processo C# (§6.8 del piano):

    <python> -m holds_worker reconstruct --input raw.ply --params params.json
                                         --output recon.ply --metrics metrics.json

- avanzamento su standard output, una riga JSON per aggiornamento
  (``{"progress": <0..1>, "message": "..."}``);
- codice di uscita 0 se le verifiche passano, 2 se la mesh è stata scritta ma una
  verifica fallisce (dettagli in ``metrics.json``), altro valore per errori.

Comandi delle foto del pannello (stesso formato dell'avanzamento; codice 0 riuscito, 1 errore con il messaggio su
standard error):

    <python> -m holds_worker photos-import --input <foto> --preview <anteprima.jpg> --result <info.json>
    <python> -m holds_worker photos-align --request <richiesta.json> --result <esito.json>
    <python> -m holds_worker photos-transfer --request <richiesta.json> --result <esito.json>
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Sequence

from holds_worker import __version__

EXIT_OK = 0
"""Ricostruzione riuscita e verifiche superate."""

EXIT_ERROR = 1
"""Errore: nessuna uscita valida prodotta."""

EXIT_CHECKS_FAILED = 2
"""Mesh scritta, ma almeno una verifica è fallita (dettagli in metrics.json)."""


def build_parser() -> argparse.ArgumentParser:
    """Costruisce il parser degli argomenti con i sottocomandi del worker."""
    parser = argparse.ArgumentParser(
        prog="holds_worker",
        description="Worker di Holds Splitter: ricostruisce la mesh chiusa di una singola presa.",
    )
    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")
    subcommands = parser.add_subparsers(dest="command", metavar="<comando>")
    subcommands.required = True

    reconstruct = subcommands.add_parser(
        "reconstruct",
        help="ricostruisce una presa da raw.ply secondo params.json",
        description=(
            "Ricostruisce una presa: legge raw.ply e params.json, scrive recon.ply e metrics.json. "
            "Codici di uscita: 0 verifiche superate, 2 mesh scritta ma verifica fallita, altro errore."
        ),
    )
    reconstruct.add_argument("--input", required=True, type=Path, metavar="raw.ply",
                             help="mesh estratta della presa (PLY binario, millimetri, riferimento della presa)")
    reconstruct.add_argument("--params", required=True, type=Path, metavar="params.json",
                             help="parametri di ricostruzione")
    reconstruct.add_argument("--output", required=True, type=Path, metavar="recon.ply",
                             help="mesh ricostruita da scrivere")
    reconstruct.add_argument("--metrics", required=True, type=Path, metavar="metrics.json",
                             help="verifiche e metriche di qualità da scrivere")
    reconstruct.set_defaults(handler=_run_reconstruct)

    photo_import = subcommands.add_parser(
        "photos-import", help="legge una foto del pannello: dimensioni, EXIF, anteprima ridotta",
        description="Legge una foto (JPEG o PNG), scrive l'anteprima ridotta e un JSON con dimensioni ed EXIF.")
    photo_import.add_argument("--input", required=True, type=Path, help="foto originale")
    photo_import.add_argument("--preview", required=True, type=Path, help="anteprima JPEG da scrivere")
    photo_import.add_argument("--result", required=True, type=Path, help="JSON con dimensioni ed EXIF da scrivere")
    photo_import.set_defaults(handler=_run_photo_import)

    photo_align = subcommands.add_parser(
        "photos-align", help="allinea le foto al modello della sessione",
        description="Allinea le foto indicate nella richiesta (automatico o con punti manuali) e scrive camere ed errori.")
    photo_align.add_argument("--request", required=True, type=Path, help="richiesta JSON")
    photo_align.add_argument("--result", required=True, type=Path, help="esito JSON da scrivere")
    photo_align.set_defaults(handler=_run_photo_align)

    photo_transfer = subcommands.add_parser(
        "photos-transfer", help="riporti dalla foto: triangoli sotto un contorno e colore campionato",
        description="Per ogni riporto della richiesta calcola i triangoli visibili sotto il contorno e, se chiesto, il colore.")
    photo_transfer.add_argument("--request", required=True, type=Path, help="richiesta JSON")
    photo_transfer.add_argument("--result", required=True, type=Path, help="esito JSON da scrivere")
    photo_transfer.set_defaults(handler=_run_photo_transfer)
    return parser


def report_progress(fraction: float, message: str) -> None:
    """Scrive una riga JSON di avanzamento su standard output."""
    print(json.dumps({"progress": round(fraction, 4), "message": message}, ensure_ascii=False), flush=True)


def _run_reconstruct(args: argparse.Namespace) -> int:
    """Esegue il sottocomando ``reconstruct``: 0 verifiche superate, 2 verifica fallita, 1 errore."""
    from holds_worker.reconstruct import Params, ReconstructionError, reconstruct

    try:
        if not args.input.is_file():
            raise ReconstructionError(f"file di ingresso non trovato: {args.input}")
        if not args.params.is_file():
            raise ReconstructionError(f"file dei parametri non trovato: {args.params}")
        params = Params.load(args.params)
        metrics = reconstruct(args.input, params, args.output, args.metrics, report_progress)
    except (ReconstructionError, ValueError, OSError) as error:
        print(f"Errore di ricostruzione: {error}", file=sys.stderr)
        return EXIT_ERROR
    return EXIT_OK if metrics["checksPassed"] else EXIT_CHECKS_FAILED


def _write_json(path: Path, data: dict) -> None:
    temporary = Path(str(path) + ".tmp")
    with open(temporary, "w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=1)
    temporary.replace(path)


def _read_request(path: Path) -> dict:
    if not path.is_file():
        raise ValueError(f"richiesta non trovata: {path}")
    with open(path, encoding="utf-8") as handle:
        return json.load(handle)


def _run_photo_import(args: argparse.Namespace) -> int:
    """Dimensioni (dopo l'orientamento EXIF), EXIF utili, focale in pixel e anteprima ridotta."""
    import cv2

    from holds_worker.exif import focal_length_pixels, read_exif
    from holds_worker.photos import PREVIEW_LONG_SIDE, read_image, write_jpeg

    try:
        image = read_image(args.input)
        height, width = image.shape[:2]
        exif = read_exif(args.input)
        focal, source = focal_length_pixels(exif, width, height)
        scale = min(1.0, PREVIEW_LONG_SIDE / max(width, height))
        preview = image if scale == 1.0 else cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        write_jpeg(args.preview, preview)
        report_progress(1.0, f"Foto letta: {width}×{height}")
        _write_json(args.result, {
            "width": int(width), "height": int(height),
            "previewWidth": int(preview.shape[1]), "previewHeight": int(preview.shape[0]),
            "exif": exif, "focalPx": None if focal is None else round(float(focal), 3), "focalSource": source,
        })
    except (ValueError, OSError) as error:
        print(f"Foto non valida: {error}", file=sys.stderr)
        return EXIT_ERROR
    return EXIT_OK


def _run_photo_align(args: argparse.Namespace) -> int:
    from holds_worker.photoalign import AlignmentError, align_photos

    try:
        result = align_photos(_read_request(args.request), report_progress)
        _write_json(args.result, result)
    except (AlignmentError, ValueError, KeyError, OSError) as error:
        print(f"Errore di allineamento: {error}", file=sys.stderr)
        return EXIT_ERROR
    return EXIT_OK


def _run_photo_transfer(args: argparse.Namespace) -> int:
    from holds_worker.photoproject import run_transfers

    try:
        result = run_transfers(_read_request(args.request), report_progress)
        _write_json(args.result, result)
    except (ValueError, KeyError, OSError) as error:
        print(f"Errore dei riporti dalla foto: {error}", file=sys.stderr)
        return EXIT_ERROR
    return EXIT_OK


def main(argv: Sequence[str] | None = None) -> int:
    """Analizza gli argomenti ed esegue il sottocomando richiesto; restituisce il codice di uscita."""
    # Uscita sempre in UTF-8, indipendentemente dalla code page della console:
    # il processo C# legge standard output e standard error come UTF-8.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.handler(args))
