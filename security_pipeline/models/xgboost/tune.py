"""
Phase 4A step 4: tune tree depth, learning rate, number of trees and regularization.

    python -m security_pipeline.models.xgboost.tune --dataset datasets/v1.1 --features pre --trials 25 \
        --out security_pipeline/artifacts/xgboost/best_params.json

Random search. Each trial trains on `train` with early stopping on `val_fit` (which also sets the number of trees)
and is scored by PR-AUC on `val_fit`. The test splits are never looked at.
"""
from __future__ import annotations

import argparse
import json
import random
import time
from pathlib import Path

from sklearn.metrics import average_precision_score

from .data import load_dataset, xy
from .feature_config import feature_columns
from .train import DEFAULT_PARAMS, fit_xgb, raw_proba

SPACE = {
    "max_depth": [3, 4, 5, 6],
    "learning_rate": [0.03, 0.05, 0.1],
    "min_child_weight": [1, 3, 5, 10],
    "subsample": [0.7, 0.8, 0.9, 1.0],
    "colsample_bytree": [0.6, 0.8, 1.0],
    "reg_lambda": [0.5, 1.0, 2.0, 5.0],
    "reg_alpha": [0.0, 0.1, 1.0],
    "gamma": [0.0, 0.5, 1.0],
}


def tune(dataset: str, features: str, trials: int, seed: int = 42) -> dict:
    ds = load_dataset(dataset)
    cols = feature_columns(ds.manifest, features)
    Xv, yv = xy(ds.part("val_fit"), cols, "binary")
    rng = random.Random(seed)
    candidates = [dict(DEFAULT_PARAMS)] + [{k: rng.choice(v) for k, v in SPACE.items()} for _ in range(trials - 1)]
    results = []
    for i, params in enumerate(candidates, 1):
        t0 = time.time()
        model, used = fit_xgb(ds, cols, "binary", params, seed)
        score = float(average_precision_score(yv, raw_proba(model, Xv, "binary")))
        results.append({"params": used, "val_fit_pr_auc": score, "trees": int(model.best_iteration) + 1,
                        "seconds": round(time.time() - t0, 1)})
        print(f"  trial {i:2d}/{len(candidates)}  PR-AUC {score:.4f}  trees {results[-1]['trees']:4d}  "
              f"depth {used['max_depth']} lr {used['learning_rate']}")
    best = max(results, key=lambda r: r["val_fit_pr_auc"])
    return {"dataset": ds.name, "features": features, "trials": len(results), "selected_by": "PR-AUC on val_fit",
            "params": best["params"], "val_fit_pr_auc": best["val_fit_pr_auc"], "all_trials": results}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--features", choices=["pre", "post"], default="pre")
    ap.add_argument("--trials", type=int, default=25)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    res = tune(a.dataset, a.features, a.trials, a.seed)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(res, indent=1))
    print(f"best PR-AUC on val_fit {res['val_fit_pr_auc']:.4f} with {res['params']}  -> {a.out}")


if __name__ == "__main__":
    main()
