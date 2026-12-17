"""
Phase 4A prediction: load a saved model and score requests.

    from security_pipeline.models.xgboost.predict import XGBDetector
    det = XGBDetector("security_pipeline/artifacts/xgboost/binary_pre",
                      multiclass_dir="security_pipeline/artifacts/xgboost/multiclass_pre")
    det.predict([{"f_grp_auth": 1, ...}])   # one dict per request, keys = feature_order.json

Output per request (the plan's "expected output"):
    known_attack_probability   calibrated probability that the request is malicious
    alert                      probability >= the alert threshold chosen on validation data
    predicted_category         most likely of the five classes (only with a multiclass model)
    model_version, prediction_timestamp

Command line (scores a CSV with the dataset's columns and prints a summary):
    python -m security_pipeline.models.xgboost.predict --model DIR [--multiclass DIR] --csv FILE
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost as xgb

from .train import apply_calibration


class XGBDetector:
    def __init__(self, model_dir: str | Path, multiclass_dir: str | Path | None = None):
        d = Path(model_dir)
        self.meta = json.loads((d / "metadata.json").read_text())
        if self.meta["task"] != "binary":
            raise ValueError(f"{d} is not a binary model")
        self.cols = json.loads((d / "feature_order.json").read_text())
        self.cal = json.loads((d / "calibration.json").read_text())
        self.threshold = json.loads((d / "threshold.json").read_text())["alert_threshold"]
        self.model = xgb.XGBClassifier()
        self.model.load_model(d / "model.json")
        self.mc = None
        if multiclass_dir:
            m = Path(multiclass_dir)
            mc_meta = json.loads((m / "metadata.json").read_text())
            self.mc_cols = json.loads((m / "feature_order.json").read_text())
            self.classes = json.loads((m / "classes.json").read_text())
            self.mc = xgb.XGBClassifier()
            self.mc.load_model(m / "model.json")
            self.mc_version = mc_meta["model_version"]

    def _matrix(self, rows, cols) -> np.ndarray:
        df = rows if isinstance(rows, pd.DataFrame) else pd.DataFrame(list(rows))
        missing = [c for c in cols if c not in df.columns]
        if missing:
            raise ValueError(f"missing features: {missing[:5]}{'...' if len(missing) > 5 else ''}")
        return df[cols].to_numpy(dtype=np.float32)

    def probabilities(self, rows) -> np.ndarray:
        return apply_calibration(self.cal, self.model.predict_proba(self._matrix(rows, self.cols))[:, 1])

    def predict(self, rows) -> list[dict]:
        p = self.probabilities(rows)
        cats = None
        if self.mc is not None:
            cats = np.asarray(self.classes)[self.mc.predict_proba(self._matrix(rows, self.mc_cols)).argmax(1)]
        now = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
        out = []
        for i, pi in enumerate(p):
            r = {"known_attack_probability": round(float(pi), 6), "alert": bool(pi >= self.threshold),
                 "model_version": self.meta["model_version"], "prediction_timestamp": now}
            if cats is not None:
                r["predicted_category"] = str(cats[i])
                r["category_model_version"] = self.mc_version
            out.append(r)
        return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True)
    ap.add_argument("--multiclass")
    ap.add_argument("--csv", required=True)
    ap.add_argument("--show", type=int, default=3)
    a = ap.parse_args()
    det = XGBDetector(a.model, a.multiclass)
    df = pd.read_csv(a.csv, low_memory=False)
    res = det.predict(df)
    print(f"{len(res)} requests scored, {sum(r['alert'] for r in res)} alerts (threshold {det.threshold:.4f})")
    for r in res[: a.show]:
        print(json.dumps(r))


if __name__ == "__main__":
    main()
