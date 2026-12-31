#!/usr/bin/env python3
"""Run the frontend behavior checks alongside publication regression scripts."""

import subprocess
from pathlib import Path


def main() -> None:
    subprocess.run(["node", str(Path(__file__).with_suffix(".js"))], check=True)


if __name__ == "__main__":
    main()
