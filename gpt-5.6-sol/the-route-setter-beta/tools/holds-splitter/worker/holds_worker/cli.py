"""Riga di comando del worker.

Contratto con il processo C# (§6.8 del piano):

    <python> -m holds_worker reconstruct --input raw.ply --params params.json
                                         --output recon.ply --metrics metrics.json

- avanzamento su standard output, una riga JSON per aggiornamento
  (``{"progress": <0..1>, "message": "..."}``);
- codice di uscita 0 se le verifiche passano, 2 se la mesh è stata scritta ma una
  verifica fallisce (dettagli in ``metrics.json``), altro valore per errori.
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
