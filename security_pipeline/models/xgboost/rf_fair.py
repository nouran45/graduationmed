"""
Phase 4A extra: a fair comparison between XGBoost and random forest.

    python -m security_pipeline.models.xgboost.rf_fair --dataset datasets/v1.1 \
        --xgb security_pipeline/artifacts/xgboost/binary_pre \
        --out security_pipeline/artifacts/xgboost/metrics/rf_fair.json

In the main run the random forest was a plain baseline: not tuned and not calibrated. Here it gets the same
treatment as XGBoost:

  1. tuned by random search, trained on `train`, scored by PR-AUC on `val_fit` (same trial count as XGBoost);
  2. Platt-calibrated on `val_cal`;
  3. alert threshold from the same false-alarm rule on `val_cal`;
  4. evaluated on `test`, `test_unseen` and the fault set.

The saved XGBoost model (already trained, not changed) is scored on the same rows. A paired bootstrap then resamples
whole runs once per round and scores BOTH models on the same resample, which gives a 95% interval for the
difference (random forest minus XGBoost). If that interval excludes 0 the difference is real for this data; if it
contains 0 the two models cannot be told apart.

Nothing is written except the JSON file. The random forest is not saved (it would need pickle).
"""
from __future__ import annotations

import argparse
import json
import random
import time
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import average_precision_score

from .data import load_dataset, xy
from .evaluate import _cal_proba, load_model
from .metrics import binary_point
from .train import apply_calibration, choose_threshold, fit_calibration

SPACE = {
    "n_estimators": [200, 300, 500],
    "max_depth": [None, 8, 12, 20],
    "min_samples_leaf": [1, 2, 5, 10],
    "max_features": ["sqrt", "log2", 0.3, 0.5],
    "class_weight": ["balanced_subsample", None],
}
DEFAULT = {"n_estimators": 300, "max_depth": None, "min_samples_leaf": 2, "max_features": "sqrt",
           "class_weight": "balanced_subsample"}          # the baseline used in the main run


def _rf(params: dict, seed: int) -> RandomForestClassifier:
    return RandomForestClassifier(**params, n_jobs=-1, random_state=seed)


def tune_rf(ds, cols, trials: int, seed: int) -> dict:
    Xtr, ytr = xy(ds.part("train"), cols, "binary")
    Xv, yv = xy(ds.part("val_fit"), cols, "binary")
    rng = random.Random(seed)
    cands = [dict(DEFAULT)] + [{k: rng.choice(v) for k, v in SPACE.items()} for _ in range(trials - 1)]
    res = []
    for i, prm in enumerate(cands, 1):
        t0 = time.time()
        score = float(average_precision_score(yv, _rf(prm, seed).fit(Xtr, ytr).predict_proba(Xv)[:, 1]))
        res.append({"params": prm, "val_fit_pr_auc": score, "seconds": round(time.time() - t0, 1)})
        print(f"  trial {i:2d}/{len(cands)}  PR-AUC {score:.4f}  {prm}")
    return {"trials": res, "best": max(res, key=lambda r: r["val_fit_pr_auc"])}


def _groups(df: pd.DataFrame) -> list[np.ndarray]:
    return pd.Series(np.arange(len(df))).groupby(df["run_id"].to_numpy()).apply(lambda s: s.to_numpy()).tolist()


def _ci(v: list[float]) -> list[float] | None:
    return [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))] if len(v) > 20 else None


def paired_bootstrap(test, unseen, faults, P: dict, thr: dict, n: int, seed: int) -> dict:
    """P[model][split] = calibrated probabilities. Resample runs of each split; same resample for both models."""
    rng = np.random.default_rng(seed)
    gt, gu = _groups(test), _groups(unseen) if unseen is not None and len(unseen) else []
    gf = _groups(faults) if faults is not None else []
    yt = test["label_binary"].to_numpy()
    yu = unseen["label_binary"].to_numpy() if gu else None
    sf = faults["violation_succeeded"].to_numpy() == 1 if gf else None
    names = ("test_pr_auc", "test_recall", "test_false_alarm_rate", "unseen_recall", "unseen_pr_auc",
             "breach_recall")
    draws = {m: {k: [] for k in names} for m in P}
    for _ in range(n):
        it = np.concatenate([gt[i] for i in rng.integers(0, len(gt), len(gt))])
        iu = np.concatenate([gu[i] for i in rng.integers(0, len(gu), len(gu))]) if gu else None
        iF = np.concatenate([gf[i] for i in rng.integers(0, len(gf), len(gf))]) if gf else None
        for m in P:
            pt, t = P[m]["test"], thr[m]
            b = binary_point(yt[it], pt[it], t)
            vals = {"test_pr_auc": b["pr_auc"], "test_recall": b["recall"], "test_false_alarm_rate": b["false_alarm_rate"]}
            if iu is not None:
                pu = P[m]["unseen"][iu]; mal = yu[iu] == 1
                vals["unseen_recall"] = float((pu[mal] >= t).mean()) if mal.any() else None
                neg = pt[it][yt[it] == 0]          # unseen attacks ranked against the resampled test non-malicious
                yy = np.r_[np.ones(mal.sum()), np.zeros(len(neg))]
                vals["unseen_pr_auc"] = float(average_precision_score(yy, np.r_[pu[mal], neg])) if mal.any() else None
            if iF is not None:
                s = sf[iF]
                vals["breach_recall"] = float((P[m]["faults"][iF][s] >= t).mean()) if s.any() else None
            for k, v in vals.items():
                draws[m][k].append(v)
    out = {m: {k: _ci([x for x in v if x is not None]) for k, v in d.items()} for m, d in draws.items()}
    diff = {}
    for k in names:
        pairs = [(a, b) for a, b in zip(draws["random_forest"][k], draws["xgboost"][k]) if a is not None and b is not None]
        if len(pairs) > 20:
            dv = [a - b for a, b in pairs]
            ci = _ci(dv)
            diff[k] = {"mean": float(np.mean(dv)), "ci95": ci,
                       "verdict": "random forest higher" if ci[0] > 0 else "XGBoost higher" if ci[1] < 0
                       else "no significant difference"}
    return {"ci95": out, "difference_rf_minus_xgb": diff}


def summarize(name, ds, P, thr, cal) -> dict:
    test, unseen = ds.part("test"), ds.part("test_unseen")
    r = {"alert_threshold": thr, "calibration": cal,
         "test": binary_point(test["label_binary"].to_numpy(), P["test"], thr)}
    if len(unseen):
        mal = unseen["label_binary"].to_numpy() == 1
        r["unseen_recall"] = float((P["unseen"][mal] >= thr).mean())
        r["unseen_per_family"] = {f: round(float((g >= thr).mean()), 4) for f, g in
                                  pd.Series(P["unseen"][mal]).groupby(unseen["family"].to_numpy()[mal])}
    if ds.faults is not None:
        f = ds.part("faults"); s = f["violation_succeeded"].to_numpy() == 1
        r["faults"] = binary_point(f["label_binary"].to_numpy(), P["faults"], thr)
        r["breach_recall"] = float((P["faults"][s] >= thr).mean()) if s.any() else None
    return r


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--xgb", help="saved XGBoost binary model folder (default: newest artifacts/xgboost_vN/binary_pre)")
    ap.add_argument("--trials", type=int, default=25)
    ap.add_argument("--target-fpr", type=float, default=None, help="default: the value saved with the XGBoost model")
    ap.add_argument("--bootstrap", type=int, default=1000)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", help="default: metrics/rf_fair.json inside that XGBoost version folder")
    a = ap.parse_args()
    t_start = time.time()

    ds = load_dataset(a.dataset)
    if not a.xgb:
        from .. import versioning
        latest = versioning.latest_dir("xgboost")
        if latest is None:
            raise SystemExit("no security_pipeline/artifacts/xgboost_vN folder found; give --xgb")
        a.xgb = str(latest / "binary_pre")
    xdir = Path(a.xgb)
    if not a.out:
        a.out = str(xdir.parent / "metrics" / "rf_fair.json")
    meta, cols, xgbm = load_model(xdir)
    if meta.get("dataset") != ds.name:
        raise SystemExit(f"XGBoost model was trained on {meta.get('dataset')}, dataset given is {ds.name}")
    xthr_file = json.loads((xdir / "threshold.json").read_text())
    target = a.target_fpr if a.target_fpr is not None else xthr_file.get("target_false_alarm_rate", 0.01)

    print(f"[1/3] tuning random forest ({a.trials} trials, PR-AUC on val_fit)")
    tuned = tune_rf(ds, cols, a.trials, a.seed)
    best = tuned["best"]["params"]
    Xtr, ytr = xy(ds.part("train"), cols, "binary")
    rf = _rf(best, a.seed).fit(Xtr, ytr)

    print("[2/3] calibrating, choosing threshold, scoring both models")
    Xc, yc = xy(ds.part("val_cal"), cols, "binary")
    cal = fit_calibration(rf.predict_proba(Xc)[:, 1], yc)
    rf_p = lambda df: apply_calibration(cal, rf.predict_proba(df[cols].to_numpy(dtype=np.float32))[:, 1])
    rf_thr = choose_threshold(rf_p(ds.part("val_cal")), yc, target)

    parts = {"test": ds.part("test"), "unseen": ds.part("test_unseen")}
    if ds.faults is not None:
        parts["faults"] = ds.part("faults")
    P = {"random_forest": {k: rf_p(v) for k, v in parts.items()},
         "xgboost": {k: _cal_proba(xdir, xgbm, v, cols) for k, v in parts.items()}}
    thr = {"random_forest": rf_thr, "xgboost": xthr_file["alert_threshold"]}

    print(f"[3/3] paired bootstrap ({a.bootstrap} rounds, resampling whole runs)")
    boot = paired_bootstrap(parts["test"], parts["unseen"], parts.get("faults"), P, thr, a.bootstrap, a.seed)

    res = {
        "dataset": ds.name, "target_false_alarm_rate": target, "xgboost_model": meta["model_version"],
        "random_forest": {"tuning": {"trials": len(tuned["trials"]), "selected_by": "PR-AUC on val_fit",
                                     "best_params": best, "val_fit_pr_auc": tuned["best"]["val_fit_pr_auc"],
                                     "all_trials": tuned["trials"]},
                          **summarize("random_forest", ds, P["random_forest"], rf_thr, cal)},
        "xgboost": summarize("xgboost", ds, P["xgboost"], thr["xgboost"],
                             json.loads((xdir / "calibration.json").read_text())),
        "paired_bootstrap": boot, "seconds": round(time.time() - t_start, 1),
    }
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(res, indent=1, default=str))

    print(f"\n{'measure':28s} {'XGBoost':>9s} {'RF fair':>9s}   difference RF-XGB (95%)  verdict")
    rows = [("test PR-AUC", "test_pr_auc", lambda r: r["test"]["pr_auc"]),
            ("test recall", "test_recall", lambda r: r["test"]["recall"]),
            ("test false-alarm rate", "test_false_alarm_rate", lambda r: r["test"]["false_alarm_rate"]),
            ("unseen recall", "unseen_recall", lambda r: r.get("unseen_recall")),
            ("unseen PR-AUC", "unseen_pr_auc", None),
            ("breach recall", "breach_recall", lambda r: r.get("breach_recall"))]
    for label, key, get in rows:
        d = boot["difference_rf_minus_xgb"].get(key)
        xv = f"{get(res['xgboost']):.4f}" if get and get(res["xgboost"]) is not None else "   -"
        rv = f"{get(res['random_forest']):.4f}" if get and get(res["random_forest"]) is not None else "   -"
        dd = f"{d['mean']:+.4f} [{d['ci95'][0]:+.4f}, {d['ci95'][1]:+.4f}]  {d['verdict']}" if d else "-"
        print(f"{label:28s} {xv:>9s} {rv:>9s}   {dd}")
    print(f"{'Brier (test)':28s} {res['xgboost']['test']['brier']:9.4f} {res['random_forest']['test']['brier']:9.4f}")
    print(f"{'ECE (test)':28s} {res['xgboost']['test']['ece']:9.4f} {res['random_forest']['test']['ece']:9.4f}")
    print(f"\nwritten {a.out}  ({res['seconds']} s)")


if __name__ == "__main__":
    main()
