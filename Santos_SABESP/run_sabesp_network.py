"""CLI do sistema modular SABESP."""

from __future__ import annotations

import argparse
from pathlib import Path

from sabesp_network import WaterSewageProject


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Executa o sistema modular de pre-projeto de redes SABESP."
    )
    parser.add_argument(
        "--config",
        default="sabesp_network_config.json",
        help="Caminho para o arquivo JSON de configuracao.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    project = WaterSewageProject(Path(args.config))
    project.run()


if __name__ == "__main__":
    main()
