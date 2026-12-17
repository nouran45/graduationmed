"""
Phase 4A operating points: how the main model behaves at different alert thresholds.

    python -m security_pipeline.models.xgboost.operating_points --out security_pipeline/artifacts/xgboost

For each rule below, the threshold is chosen on `val_cal` only (never on test data), then applied unchanged to
`test`, `test_unseen` and the fault set:

    FAR 0.1% ... 5%   lowest threshold that flags at most that share of non-malicious val_cal requests
    F1-optimal        threshold with the best F1 on val_cal
    0.5               the naive default, for reference

The saved model keeps its own threshold (threshold.json, 1% by default); this module only reports alternatives.
Reads predictions/binary_pre.csv written by run_all.py (no retraining).
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import precision_recall_curve

from .train import choose_threshold

TARGETS = (0.001, 0.005, 0.01, 0.02, 0.05)


def _rates(df: pd.DataFrame, thr: float) -> dict:
    y = df["label_binary"].to_numpy(); p = df["p"].to_numpy()
    flag = p >= thr
    tp = int((flag & (y == 1)).sum()); fp = int((flag & (y == 0)).sum())
    pos = int((y == 1).sum()); neg = int((y == 0).sum())
    rec = tp / pos if pos else None
    prec = tp / (tp + fp) if tp + fp else None
    return {"recall": rec, "false_alarm_rate": fp / neg if neg else None, "precision": prec,
            "f1": (2 * prec * rec / (prec + rec)) if prec and rec else (0.0 if pos else None),
            "alerts": int(flag.sum()), "false_alarms": fp, "requests": int(len(df))}


def compute(out: Path) -> dict:
    pred = pd.read_csv(out / "predictions" / "binary_pre.csv", low_memory=False)
    part = {k: g for k, g in pred.groupby("part")}
    cal = part["val_cal"]
    y, p = cal["label_binary"].to_numpy(), cal["p"].to_numpy()

    rules = [(f"FAR {t * 100:g}%", choose_threshold(p, y, t), t) for t in TARGETS]
    pr, rc, th = precision_recall_curve(y, p)
    f1 = np.where(pr[:-1] + rc[:-1] > 0, 2 * pr[:-1] * rc[:-1] / np.maximum(pr[:-1] + rc[:-1], 1e-12), 0)
    rules.append(("F1-optimal", float(th[int(np.argmax(f1))]), None))
    rules.append(("0.5 (naive)", 0.5, None))

    rows = []
    for name, thr, target in rules:
        r = {"rule": name, "threshold": thr, "target_false_alarm_rate": target, "val_cal": _rates(cal, thr)}
        if "test" in part:
            r["test"] = _rates(part["test"], thr)
        if "test_unseen" in part:
            u = part["test_unseen"]
            r["test_unseen_recall"] = _rates(u[u["label_binary"] == 1], thr)["recall"] if (u["label_binary"] == 1).any() else None
        if "faults" in part:
            f = part["faults"]
            succ = f[f["violation_succeeded"] == 1]
            r["faults"] = {**_rates(f, thr), "recall_on_successful_violations":
                           float((succ["p"] >= thr).mean()) if len(succ) else None}
        rows.append(r)
    saved = json.loads((out / "binary_pre" / "threshold.json").read_text())
    res = {"model": "binary_pre", "chosen_on": "val_cal", "saved_threshold": saved, "operating_points": rows,
           "test_non_malicious_requests": int((part["test"]["label_binary"] == 0).sum()) if "test" in part else None}
    (out / "metrics" / "operating_points.json").write_text(json.dumps(res, indent=1))
    return res


def table(res: dict) -> pd.DataFrame:
    f = lambda x: "n/a" if x is None else f"{x:.3f}"
    out = []
    for r in res["operating_points"]:
        t = r.get("test", {})
        out.append([r["rule"], f"{r['threshold']:.4f}", f(t.get("recall")), f(t.get("false_alarm_rate")),
                    f(t.get("precision")), f(t.get("f1")), t.get("false_alarms", "n/a"),
                    f(r.get("test_unseen_recall")), f(r.get("faults", {}).get("recall_on_successful_violations"))])
    return pd.DataFrame(out, columns=["Rule (on validation)", "Threshold", "Recall", "FAR", "Precision", "F1",
                                      "False alarms", "Unseen recall", "Breach recall"])


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default="security_pipeline/artifacts/xgboost")
    a = ap.parse_args()
    res = compute(Path(a.out))
    print(table(res).to_string(index=False))


if __name__ == "__main__":
    main()
