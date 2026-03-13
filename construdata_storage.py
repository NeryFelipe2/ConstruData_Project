from __future__ import annotations

from pathlib import Path
from shutil import copy2
from typing import Callable

PROJECT_ROOT = Path(__file__).resolve().parent
DATA_DIR = PROJECT_ROOT / "data"
UPLOAD_DIR = DATA_DIR / "uploads"
OUTPUT_DIR = DATA_DIR / "output"
LOGS_DIR = PROJECT_ROOT / "logs"


def ensure_storage_dirs() -> None:
    for directory in (UPLOAD_DIR, OUTPUT_DIR, LOGS_DIR):
        directory.mkdir(parents=True, exist_ok=True)


def _same_path(left: Path, right: Path) -> bool:
    try:
        return left.resolve() == right.resolve()
    except OSError:
        return False


LEGACY_STORAGE_MAP = (
    (PROJECT_ROOT / "API" / "data" / "uploads", UPLOAD_DIR),
    (PROJECT_ROOT / "API" / "data" / "output", OUTPUT_DIR),
    (PROJECT_ROOT / "API" / "logs", LOGS_DIR),
    (PROJECT_ROOT / "backend" / "data" / "uploads", UPLOAD_DIR),
    (PROJECT_ROOT / "backend" / "data" / "output", OUTPUT_DIR),
    (PROJECT_ROOT / "backend" / "logs", LOGS_DIR),
    (PROJECT_ROOT / "backend" / "backend" / "data" / "uploads", UPLOAD_DIR),
    (PROJECT_ROOT / "backend" / "backend" / "data" / "output", OUTPUT_DIR),
)


def migrate_legacy_storage(
    log_fn: Callable[[str], None] | None = None,
) -> list[tuple[Path, Path]]:
    ensure_storage_dirs()
    migrated: list[tuple[Path, Path]] = []

    for source_root, target_root in LEGACY_STORAGE_MAP:
        if not source_root.exists() or _same_path(source_root, target_root):
            continue

        for source_file in source_root.rglob("*"):
            if not source_file.is_file():
                continue

            relative_path = source_file.relative_to(source_root)
            target_file = target_root / relative_path
            target_file.parent.mkdir(parents=True, exist_ok=True)

            should_copy = not target_file.exists()
            if not should_copy:
                src_stat = source_file.stat()
                dst_stat = target_file.stat()
                should_copy = src_stat.st_mtime > dst_stat.st_mtime + 1e-6 or (
                    abs(src_stat.st_mtime - dst_stat.st_mtime) <= 1e-6
                    and src_stat.st_size != dst_stat.st_size
                )

            if should_copy:
                copy2(source_file, target_file)
                migrated.append((source_file, target_file))
                if log_fn is not None:
                    log_fn(f"Storage migrado: {source_file} -> {target_file}")

    return migrated


ensure_storage_dirs()
