"""Punto di ingresso per ``python -m holds_worker``."""

import sys

from holds_worker.cli import main

if __name__ == "__main__":
    sys.exit(main())
