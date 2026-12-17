"""
Phase 4A evaluation of a saved model.

    python -m security_pipeline.models.xgboost.evaluate --model security_pipeline/artifacts/xgboost/binary_pre \
        --dataset datasets/v1.1 [--cross datasets/v2.0] [--out metrics.json]

Reported separately, never mixed:
    test          known attack families the model was trained on (with 95% intervals, resampling runs)
    test_unseen   the held-out families AUTH-2, UA-4, CS-1 (never used for training or thresholds)
    faults        the fault evaluation set: attacks that SUCCEEDED because a check was switched off
    cross         a different batch (for example v2.0 when the model was trained on v1.0)

All binary numbers use the calibrated probability and the alert threshold saved with the model.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost as xgb

from .data import Dataset, load_dataset, xy
from .feature_config import CLASSES, MALICIOUS
from .metrics import binary_point, bootstrap, multiclass_point, per_family, reliability
from .train import apply_calibration


def load_model(model_dir: Path):
    meta = json.loads((model_dir / "metadata.json").read_text())
    cols = json.loads((model_dir / "feature_order.json").read_text())
    m = xgb.XGBClassifier()
    m.load_model(model_dir / "model.json")
    return meta, cols, m


def _cal_proba(model_dir: Path, m, df: pd.DataFrame, cols: list[str]) -> np.ndarray:
    cal = json.loads((model_dir / "calibration.json").read_text())
    return apply_calibration(cal, m.predict_proba(df[cols].to_numpy(dtype=np.float32))[:, 1])


def _check_columns(df: pd.DataFrame, cols: list[str], where: str) -> None:
    missing = [c for c in cols if c not in df.columns]
    if missing:
        raise SystemExit(f"{where} lacks features the model needs: {missing[:5]}")


def binary_report(model_dir: Path, ds: Dataset, cross: Dataset | None = None, n_boot: int = 1000) -> dict:
    meta, cols, m = load_model(model_dir)
    thr = json.loads((model_dir / "threshold.json").read_text())["alert_threshold"]
    rep = {"model_version": meta["model_version"], "task": "binary", "feature_set": meta["feature_set"],
           "dropped_features": meta["dropped_features"], "alert_threshold": thr, "dataset": ds.name}

    test = ds.part("test"); _check_columns(test, cols, ds.name)
    p = _cal_proba(model_dir, m, test, cols)
    rep["test"] = {**binary_point(test["label_binary"].to_numpy(), p, thr),
                   "ci95": bootstrap(test, p, thr, n_boot), "per_family": per_family(test, p, thr),
                   "reliability": reliability(test["label_binary"].to_numpy(), p)}

    unseen = ds.part("test_unseen")
    if len(unseen):
        pu = _cal_proba(model_dir, m, unseen, cols)
        mal = unseen["label_binary"].to_numpy() == 1
        # ranking quality: unseen attacks against the test split's non-malicious requests
        neg = test[test["label_binary"] == 0]
        both = pd.concat([unseen[mal], neg])
        pb = np.concatenate([pu[mal], p[test["label_binary"].to_numpy() == 0]])
        rep["test_unseen"] = {"malicious_requests": int(mal.sum()),
                              "recall": float((pu[mal] >= thr).mean()) if mal.any() else None,
                              "vs_test_non_malicious": binary_point(both["label_binary"].to_numpy(), pb, thr),
                              "ci95": bootstrap(both, pb, thr, n_boot), "per_family": per_family(unseen, pu, thr)}

    if ds.faults is not None:
        f = ds.part("faults"); _check_columns(f, cols, "eval_faults")
        pf = _cal_proba(model_dir, m, f, cols)
        succ = f["violation_succeeded"].to_numpy() == 1
        rep["faults"] = {**binary_point(f["label_binary"].to_numpy(), pf, thr),
                         "successful_violations": int(succ.sum()),
                         "recall_on_successful_violations": float((pf[succ] >= thr).mean()) if succ.any() else None,
                         "per_family": per_family(f, pf, thr)}

    if cross is not None:
        c = cross.part("all"); _check_columns(c, cols, cross.name)
        pc = _cal_proba(model_dir, m, c, cols)
        rep["cross"] = {"dataset": cross.name, **binary_point(c["label_binary"].to_numpy(), pc, thr),
                        "ci95": bootstrap(c, pc, thr, n_boot), "per_family": per_family(c, pc, thr)}
    return rep


def multiclass_report(model_dir: Path, ds: Dataset) -> dict:
    meta, cols, m = load_model(model_dir)
    rep = {"model_version": meta["model_version"], "task": "multiclass", "feature_set": meta["feature_set"],
           "dataset": ds.name}
    test = ds.part("test")
    X, y = xy(test, cols, "multiclass")
    rep["test"] = multiclass_point(y, m.predict_proba(X).argmax(1))
    unseen = ds.part("test_unseen")
    if len(unseen):
        Xu, yu = xy(unseen, cols, "multiclass")
        pred = m.predict_proba(Xu).argmax(1)
        mal = np.isin(yu, [CLASSES.index(c) for c in MALICIOUS])
        rep["test_unseen"] = {"malicious_requests": int(mal.sum()),
                              "flagged_as_any_attack_class": float(np.isin(pred[mal], [CLASSES.index(c) for c in MALICIOUS]).mean()),
                              "exact_class": float((pred[mal] == yu[mal]).mean())}
    if ds.faults is not None:
        Xf, yf = xy(ds.part("faults"), cols, "multiclass")
        rep["faults"] = multiclass_point(yf, m.predict_proba(Xf).argmax(1))
    return rep


def baseline_report(models: dict, ds: Dataset, cols: list[str], target_fpr: float, n_boot: int = 0) -> dict:
    from .train import choose_threshold
    out = {}
    Xc, yc = xy(ds.part("val_cal"), cols, "binary")
    test = ds.part("test"); unseen = ds.part("test_unseen")
    for name, mdl in models.items():
        thr = choose_threshold(mdl.predict_proba(Xc)[:, 1], yc, target_fpr)
        p = mdl.predict_proba(test[cols].to_numpy(dtype=np.float32))[:, 1]
        r = {"alert_threshold": thr, "test": binary_point(test["label_binary"].to_numpy(), p, thr)}
        if len(unseen):
            pu = mdl.predict_proba(unseen[cols].to_numpy(dtype=np.float32))[:, 1]
            mal = unseen["label_binary"].to_numpy() == 1
            r["test_unseen"] = {"recall": float((pu[mal] >= thr).mean()) if mal.any() else None}
        if ds.faults is not None:
            f = ds.part("faults")
            pf = mdl.predict_proba(f[cols].to_numpy(dtype=np.float32))[:, 1]
            succ = f["violation_succeeded"].to_numpy() == 1
            r["faults"] = {**binary_point(f["label_binary"].to_numpy(), pf, thr),
                           "recall_on_successful_violations": float((pf[succ] >= thr).mean()) if succ.any() else None}
        out[name] = r
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True)
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--cross")
    ap.add_argument("--bootstrap", type=int, default=1000)
    ap.add_argument("--out")
    a = ap.parse_args()
    d = Path(a.model)
    task = json.loads((d / "metadata.json").read_text())["task"]
    ds = load_dataset(a.dataset)
    rep = (binary_report(d, ds, load_dataset(a.cross) if a.cross else None, a.bootstrap) if task == "binary"
           else multiclass_report(d, ds))
    text = json.dumps(rep, indent=1)
    if a.out:
        Path(a.out).write_text(text)
    t = rep["test"]
    print(f"test: " + (f"PR-AUC {t['pr_auc']:.4f}  recall {t['recall']:.4f}  false alarms {t['false_alarm_rate']:.4f}"
                       if task == "binary" else f"macro-F1 {t['macro_f1']:.4f}"))


if __name__ == "__main__":
    main()
