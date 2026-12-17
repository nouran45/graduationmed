"""
Numbered result folders, so it is always clear which run is newer.

    security_pipeline/artifacts/xgboost_v1, xgboost_v2, ...      Phase 4A runs
    security_pipeline/artifacts/gru_v1,     gru_v2, ...          Phase 4B runs

A run without --out writes to the next free number. A run that needs another model (the GRU comparison needs
XGBoost) uses the highest-numbered folder by default. Folders without a number are ignored.
"""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path("security_pipeline/artifacts")


def _numbers(root: Path, family: str) -> list[tuple[int, Path]]:
    pat = re.compile(rf"^{re.escape(family)}_v(\d+)$")
    if not root.exists():
        return []
    return sorted((int(m.group(1)), p) for p in root.iterdir() if p.is_dir() and (m := pat.match(p.name)))


def next_dir(family: str, root: Path = ROOT) -> Path:
    nums = _numbers(root, family)
    return root / f"{family}_v{(nums[-1][0] + 1) if nums else 1}"


def latest_dir(family: str, root: Path = ROOT) -> Path | None:
    nums = _numbers(root, family)
    return nums[-1][1] if nums else None


def label(path: Path) -> str:
    """'gru_v2' for security_pipeline/artifacts/gru_v2; the folder name otherwise."""
    return Path(path).resolve().name
