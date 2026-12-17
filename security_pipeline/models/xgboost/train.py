"""
Phase 4A: train the XGBoost known-attack classifier (and the two baselines from the plan).

    python -m security_pipeline.models.xgboost.train --dataset datasets/v1.1 --task binary --features pre \
        --out security_pipeline/artifacts/xgboost/binary_pre [--params best_params.json] [--drop f_err_rate_300s,...]

binary      malicious (the three attack classes) versus not malicious (normal and benign mistakes)
multiclass  which of the five classes

Training uses `train`; early stopping uses `val_fit`; calibration and the alert threshold use `val_cal`
(see data.py). Nothing from `test`, `test_unseen` or the fault set is used here.

Saved (no pickle: everything is JSON or XGBoost's own JSON format):
    model.json  feature_order.json  calibration.json  threshold.json  metadata.json  (classes.json for multiclass)
"""
from __future__ import annotations

import argparse
import hashlib
import json
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import xgboost as xgb
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.utils.class_weight import compute_sample_weight

from .data import Dataset, load_dataset, xy
from .feature_config import CLASSES, feature_columns

MODEL_FAMILY = "mediguard-xgb"
DEFAULT_PARAMS = {"max_depth": 4, "learning_rate": 0.05, "min_child_weight": 5, "subsample": 0.8,
                  "colsample_bytree": 0.8, "reg_lambda": 1.0, "reg_alpha": 0.0, "gamma": 0.0}
MAX_TREES = 2000
EARLY_STOP = 50


# ---------------------------------------------------------------- XGBoost
def fit_xgb(ds: Dataset, cols: list[str], task: str, params: dict | None = None, seed: int = 42):
    params = {**DEFAULT_PARAMS, **(params or {})}
    Xtr, ytr = xy(ds.part("train"), cols, task)
    Xva, yva = xy(ds.part("val_fit"), cols, task)
    common = dict(n_estimators=MAX_TREES, early_stopping_rounds=EARLY_STOP, tree_method="hist",
                  random_state=seed, n_jobs=-1, **params)
    if task == "binary":
        neg, pos = int((ytr == 0).sum()), int((ytr == 1).sum())
        model = xgb.XGBClassifier(objective="binary:logistic", eval_metric="aucpr",
                                  scale_pos_weight=neg / max(pos, 1), **common)
        model.fit(Xtr, ytr, eval_set=[(Xva, yva)], verbose=False)
    else:
        model = xgb.XGBClassifier(objective="multi:softprob", num_class=len(CLASSES), eval_metric="mlogloss", **common)
        model.fit(Xtr, ytr, sample_weight=compute_sample_weight("balanced", ytr), eval_set=[(Xva, yva)],
                  sample_weight_eval_set=[compute_sample_weight("balanced", yva)], verbose=False)
    return model, params


def raw_proba(model, X: np.ndarray, task: str) -> np.ndarray:
    p = model.predict_proba(X)
    return p[:, 1] if task == "binary" else p


# ---------------------------------------------------------------- calibration and threshold (binary)
def _logit(p: np.ndarray) -> np.ndarray:
    p = np.clip(np.asarray(p, dtype=float), 1e-6, 1 - 1e-6)
    return np.log(p / (1 - p))


def fit_calibration(p_raw: np.ndarray, y: np.ndarray) -> dict:
    """
    Platt scaling: calibrated = sigmoid(a * logit(raw) + b), fitted on val_cal.

    A smooth, strictly increasing curve, so it keeps the order of the requests and does not merge different scores
    into ties. (Isotonic regression was tried first: on validation sets of a few thousand requests it collapsed the
    probabilities into a handful of steps, which made thresholds coarse.)
    """
    if len(np.unique(y)) < 2 or len(y) < 50:
        return {"method": "identity", "reason": "val_cal too small or one class only"}
    lr = LogisticRegression(C=1e6, max_iter=1000).fit(_logit(p_raw).reshape(-1, 1), y)
    a, b = float(lr.coef_[0, 0]), float(lr.intercept_[0])
    if a <= 0:
        return {"method": "identity", "reason": "fitted slope not positive"}
    return {"method": "platt", "a": a, "b": b}


def apply_calibration(cal: dict, p_raw: np.ndarray) -> np.ndarray:
    if cal["method"] == "identity":
        return np.asarray(p_raw, dtype=float)
    if cal["method"] == "platt":
        return 1.0 / (1.0 + np.exp(-(cal["a"] * _logit(p_raw) + cal["b"])))
    if cal["method"] == "isotonic":                     # older saved models
        return np.interp(p_raw, np.asarray(cal["x"]), np.asarray(cal["y"]))
    raise ValueError(f"unknown calibration method {cal['method']!r}")


def choose_threshold(p: np.ndarray, y: np.ndarray, target_fpr: float) -> float:
    """Lowest threshold whose false-alarm rate on non-malicious val_cal rows stays at or below target_fpr."""
    neg = np.sort(p[y == 0])[::-1]
    if len(neg) == 0:
        return 0.5
    k = int(np.floor(target_fpr * len(neg)))
    k = min(k, len(neg) - 1)
    thr = float(np.nextafter(neg[k], np.inf))
    return min(thr, 1.0)


# ---------------------------------------------------------------- baselines (plan step 2)
def fit_baselines(ds: Dataset, cols: list[str], seed: int = 42) -> dict:
    Xtr, ytr = xy(ds.part("train"), cols, "binary")
    lr = make_pipeline(StandardScaler(), LogisticRegression(max_iter=3000, class_weight="balanced"))
    rf = RandomForestClassifier(n_estimators=300, min_samples_leaf=2, class_weight="balanced_subsample",
                                n_jobs=-1, random_state=seed)
    return {"logistic_regression": lr.fit(Xtr, ytr), "random_forest": rf.fit(Xtr, ytr)}


# ---------------------------------------------------------------- saving
def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def train_and_save(ds: Dataset, out: Path, task: str, feature_set: str, drop: tuple = (), params: dict | None = None,
                   target_fpr: float = 0.01, seed: int = 42) -> dict:
    t0 = time.time()
    cols = feature_columns(ds.manifest, feature_set, drop)
    model, used = fit_xgb(ds, cols, task, params, seed)
    out.mkdir(parents=True, exist_ok=True)
    model.save_model(out / "model.json")
    (out / "feature_order.json").write_text(json.dumps(cols, indent=1))

    meta = {
        "model_family": MODEL_FAMILY, "task": task, "feature_set": feature_set, "dropped_features": list(drop),
        "model_version": f"{MODEL_FAMILY}-{task}-{feature_set}{'-ablation' if drop else ''}-{ds.name}-"
                         f"{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}",
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "dataset": ds.name, "dataset_manifest_sha256": _sha(ds.path / "manifest.json"),
        "params": used, "best_iteration": int(model.best_iteration), "seed": seed,
        "xgboost_version": xgb.__version__, "rows": {k: int(len(ds.part(k))) for k in ("train", "val_fit", "val_cal")},
    }
    if task == "binary":
        Xc, yc = xy(ds.part("val_cal"), cols, task)
        pr = raw_proba(model, Xc, task)
        cal = fit_calibration(pr, yc)
        thr = choose_threshold(apply_calibration(cal, pr), yc, target_fpr)
        (out / "calibration.json").write_text(json.dumps(cal))
        (out / "threshold.json").write_text(json.dumps({"alert_threshold": thr, "target_false_alarm_rate": target_fpr,
                                                        "chosen_on": "val_cal"}, indent=1))
        meta["alert_threshold"] = thr
    else:
        (out / "classes.json").write_text(json.dumps(list(CLASSES), indent=1))
    meta["train_seconds"] = round(time.time() - t0, 1)
    (out / "metadata.json").write_text(json.dumps(meta, indent=1))
    return meta


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--task", choices=["binary", "multiclass"], default="binary")
    ap.add_argument("--features", choices=["pre", "post"], default="pre")
    ap.add_argument("--drop", default="", help="comma-separated features to leave out (ablation)")
    ap.add_argument("--params", help="best_params.json from tune.py (default: built-in defaults)")
    ap.add_argument("--target-fpr", type=float, default=0.01, help="false-alarm rate the alert threshold aims for")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    params = json.loads(Path(a.params).read_text())["params"] if a.params else None
    ds = load_dataset(a.dataset)
    meta = train_and_save(ds, Path(a.out), a.task, a.features, tuple(x for x in a.drop.split(",") if x),
                          params, a.target_fpr, a.seed)
    print(json.dumps({k: meta[k] for k in ("model_version", "best_iteration", "train_seconds")}, indent=1))


if __name__ == "__main__":
    main()
