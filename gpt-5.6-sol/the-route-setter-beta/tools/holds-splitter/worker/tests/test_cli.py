"""Test della riga di comando del worker (contratto del §6.8)."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

from holds_worker.cli import EXIT_ERROR, build_parser, main

WORKER_DIR = Path(__file__).resolve().parents[1]


def test_help_as_module() -> None:
    """``python -m holds_worker --help`` risponde con codice 0 ed elenca ``reconstruct``."""
    result = subprocess.run(
        [sys.executable, "-m", "holds_worker", "--help"],
        cwd=WORKER_DIR, capture_output=True, text=True, encoding="utf-8", check=False,
    )
    assert result.returncode == 0
    assert "reconstruct" in result.stdout


def test_reconstruct_accepts_contract_arguments() -> None:
    """Il sottocomando accetta esattamente gli argomenti del contratto."""
    args = build_parser().parse_args([
        "reconstruct", "--input", "raw.ply", "--params", "params.json",
        "--output", "recon.ply", "--metrics", "metrics.json",
    ])
    assert args.command == "reconstruct"
    assert (args.input, args.params, args.output, args.metrics) == (
        Path("raw.ply"), Path("params.json"), Path("recon.ply"), Path("metrics.json"))


def test_reconstruct_requires_all_arguments() -> None:
    """Mancando un argomento obbligatorio, argparse esce con codice 2."""
    with pytest.raises(SystemExit) as error:
        main(["reconstruct", "--input", "raw.ply"])
    assert error.value.code == 2


def test_reconstruct_missing_input_is_error(tmp_path: Path) -> None:
    """Un file di ingresso inesistente è un errore generico (codice 1), non una verifica fallita."""
    assert main([
        "reconstruct", "--input", str(tmp_path / "raw.ply"), "--params", str(tmp_path / "params.json"),
        "--output", str(tmp_path / "recon.ply"), "--metrics", str(tmp_path / "metrics.json"),
    ]) == EXIT_ERROR
