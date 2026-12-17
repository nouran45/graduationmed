"""
Loading a Phase 3 dataset for Phase 4A.

Splits come from Phase 3 (by run, so one run never appears in two splits). The validation split is divided once
more, again by run, into two halves:

    val_fit   early stopping and hyper-parameter selection
    val_cal   probability calibration and the alert threshold

so the probabilities and the threshold are not tuned on the same rows that picked the model.
"""
from __future__ import annotations

import hashlib
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

from .feature_config import CLASSES, load_manifest


@dataclass
class Dataset:
    name: str
    path: Path
    manifest: dict
    frame: pd.DataFrame                 # the main dataset (train / val / test / test_unseen)
    faults: pd.DataFrame | None         # eval_faults/ if the dataset has one

    def part(self, name: str) -> pd.DataFrame:
        """train | val | val_fit | val_cal | test | test_unseen | all | faults"""
        f = self.frame
        if name == "faults":
            if self.faults is None:
                raise ValueError(f"{self.name} has no eval_faults/ folder")
            return self.faults
        if name == "all":
            return f
        if name in ("val_fit", "val_cal"):
            v = f[f["split"] == "val"]
            half = v["run_id"].map(_half)
            return v[half == (0 if name == "val_fit" else 1)]
        return f[f["split"] == name]


def _half(run_id: str) -> int:
    return int(hashlib.sha256(run_id.encode()).hexdigest(), 16) % 2


def _read(csv: Path) -> pd.DataFrame:
    df = pd.read_csv(csv, low_memory=False)
    for c in ("label_class", "family", "run_id", "split", "request_id", "session_key"):
        if c in df:
            df[c] = df[c].astype(str)
    unknown = set(df["label_class"]) - set(CLASSES)
    if unknown:
        raise ValueError(f"{csv}: unexpected classes {unknown}")
    return df


def load_dataset(path: str | Path) -> Dataset:
    path = Path(path)
    manifest = load_manifest(path)
    frame = _read(path / "xgb_features.csv")
    fdir = path / "eval_faults" / "xgb_features.csv"
    faults = _read(fdir) if fdir.exists() else None
    return Dataset(manifest.get("version", path.name), path, manifest, frame, faults)


def xy(df: pd.DataFrame, cols: list[str], task: str) -> tuple[np.ndarray, np.ndarray]:
    X = df[cols].to_numpy(dtype=np.float32)
    if task == "binary":
        y = df["label_binary"].to_numpy(dtype=np.int32)
    else:
        y = df["label_class"].map({c: i for i, c in enumerate(CLASSES)}).to_numpy(dtype=np.int32)
    return X, y
