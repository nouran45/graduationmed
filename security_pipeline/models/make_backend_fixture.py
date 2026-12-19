"""
Writes backend/tests/fixtures/security_models_reference.json: reference outputs of the REAL xgboost / torch models,
which the backend's numpy runners (backend/security/detection) must reproduce (tests/test_security_detection.py).

Needs requirements-ml.txt (xgboost, torch). Run from the repository root after a new model release:

    python -m security_pipeline.models.make_backend_fixture --dataset datasets/v1.2 \
        --xgb security_pipeline/artifacts/xgboost_v3 --gru security_pipeline/artifacts/gru_v3/gru
"""
from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost

from .gru.predict import GRUDetector, _ts
from .xgboost.predict import XGBDetector

OUT = Path(__file__).resolve().parents[2] / "backend" / "tests" / "fixtures" / "security_models_reference.json"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True, help="a dataset folder with xgb_features.csv and events_labeled.jsonl")
    ap.add_argument("--xgb", required=True, help="xgboost release folder (with binary_pre/ and multiclass_pre/)")
    ap.add_argument("--gru", required=True, help="GRU model folder")
    ap.add_argument("--out", default=str(OUT))
    a = ap.parse_args()
    d = Path(a.dataset)

    det = XGBDetector(Path(a.xgb) / "binary_pre", Path(a.xgb) / "multiclass_pre")
    df = pd.read_csv(d / "xgb_features.csv", low_memory=False)
    p = det.probabilities(df)
    order = np.argsort(p)               # rows spread over the whole score range + the 50 highest
    idx = np.unique(np.r_[order[np.linspace(0, len(p) - 1, 150).astype(int)], order[-50:]])
    rows = df.iloc[idx][det.cols]
    mcp = det.mc.predict_proba(rows[det.mc_cols].to_numpy(np.float32))
    fx = {"source": f"xgboost {xgboost.__version__} / torch, security_pipeline predict.py, dataset {d.name}",
          "xgb": {"columns": det.cols, "rows": rows.to_numpy().tolist(), "probability": p[idx].tolist(),
                  "category": [det.classes[i] for i in mcp.argmax(1)], "category_probability": mcp.max(1).tolist()}}

    g = GRUDetector(a.gru)
    by = defaultdict(list)
    with open(d / "events_labeled.jsonl") as f:
        for line in f:
            e = json.loads(line)
            by[e["session_key"]].append(e)
    keys = sorted(by, key=lambda k: -len(by[k]))
    attacks = [k for k in keys if any(e.get("label_class") in ("unauthorized_access", "authentication_abuse")
                                      for e in by[k])]
    sessions = []
    for k in keys[:5] + keys[200:210] + attacks[:10]:
        evs = sorted(by[k], key=_ts)[:60]
        r = g.score_session(evs)
        sessions.append({"events": [{"event_type": e["event_type"], "outcome": e.get("outcome"),
                                     "status_code": e.get("status_code"), "ts": round(_ts(e), 3)} for e in evs],
                         "surprise": r["surprise"], "running_score": r["running_score"], "alert_index": r["alert_index"]})
    fx["gru"] = {"threshold": g.threshold, "method": g.method, "sessions": sessions}
    Path(a.out).write_text(json.dumps(fx))
    print(f"{a.out}: {len(idx)} request rows, {len(sessions)} sessions")


if __name__ == "__main__":
    main()
