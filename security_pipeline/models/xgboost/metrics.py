"""Metrics for Phase 4A, with confidence intervals that resample whole runs (rows of one run are not independent)."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.metrics import (average_precision_score, brier_score_loss, confusion_matrix, f1_score,
                             matthews_corrcoef, precision_recall_fscore_support, roc_auc_score)

from .feature_config import CLASSES


def _safe(fn, y, p):
    return float(fn(y, p)) if len(np.unique(y)) == 2 else None


def binary_point(y: np.ndarray, p: np.ndarray, thr: float) -> dict:
    pred = (p >= thr).astype(int)
    tp = int(((pred == 1) & (y == 1)).sum()); fp = int(((pred == 1) & (y == 0)).sum())
    fn = int(((pred == 0) & (y == 1)).sum()); tn = int(((pred == 0) & (y == 0)).sum())
    return {
        "rows": int(len(y)), "malicious": int(y.sum()),
        "pr_auc": _safe(average_precision_score, y, p), "roc_auc": _safe(roc_auc_score, y, p),
        "brier": float(brier_score_loss(y, p)) if len(y) else None,
        "recall": tp / (tp + fn) if tp + fn else None,                 # share of malicious requests flagged
        "false_alarm_rate": fp / (fp + tn) if fp + tn else None,       # share of non-malicious requests flagged
        "precision": tp / (tp + fp) if tp + fp else None,
        "f1": float(f1_score(y, pred, zero_division=0)) if y.sum() else None,
        "mcc": float(matthews_corrcoef(y, pred)) if len(np.unique(y)) == 2 else None,
        "ece": ece(y, p),
        "tp": tp, "fp": fp, "fn": fn, "tn": tn,
    }


def bootstrap(df: pd.DataFrame, p: np.ndarray, thr: float, n: int = 1000, seed: int = 0) -> dict:
    """95% intervals for PR-AUC, recall and false-alarm rate, resampling runs with replacement."""
    y = df["label_binary"].to_numpy()
    runs = df["run_id"].to_numpy()
    groups = pd.Series(np.arange(len(df))).groupby(runs).apply(lambda s: s.to_numpy()).tolist()
    rng = np.random.default_rng(seed)
    out = {"pr_auc": [], "recall": [], "false_alarm_rate": []}
    for _ in range(n):
        idx = np.concatenate([groups[i] for i in rng.integers(0, len(groups), len(groups))])
        m = binary_point(y[idx], p[idx], thr)
        for k in out:
            if m[k] is not None:
                out[k].append(m[k])
    return {k: [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))] if len(v) > 20 else None
            for k, v in out.items()}


def per_family(df: pd.DataFrame, p: np.ndarray, thr: float) -> list[dict]:
    """Share of each family's requests that are flagged (detection for attacks, false alarms for the rest)."""
    rows = []
    for fam, g in df.assign(_p=p).groupby("family"):
        mal = g["label_binary"] == 1
        rows.append({"family": fam, "requests": int(len(g)), "malicious_requests": int(mal.sum()),
                     "flagged_malicious": round(float((g.loc[mal, "_p"] >= thr).mean()), 4) if mal.any() else None,
                     "flagged_non_malicious": round(float((g.loc[~mal, "_p"] >= thr).mean()), 4) if (~mal).any() else None})
    return sorted(rows, key=lambda r: r["family"])


def ece(y: np.ndarray, p: np.ndarray, bins: int = 10) -> float | None:
    """Expected calibration error: average gap between predicted probability and observed rate, over 10 bins."""
    if not len(y):
        return None
    edges = np.linspace(0, 1, bins + 1)
    idx = np.clip(np.digitize(p, edges[1:-1]), 0, bins - 1)
    return float(sum(abs(p[idx == b].mean() - y[idx == b].mean()) * (idx == b).sum() for b in range(bins) if (idx == b).any()) / len(y))


def reliability(y: np.ndarray, p: np.ndarray, bins: int = 10) -> list[dict]:
    edges = np.linspace(0, 1, bins + 1)
    out = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (p >= lo) & ((p < hi) | (hi == 1.0))
        if m.any():
            out.append({"bin": f"{lo:.1f}-{hi:.1f}", "rows": int(m.sum()), "mean_predicted": round(float(p[m].mean()), 4),
                        "observed_malicious": round(float(y[m].mean()), 4)})
    return out


def multiclass_point(y: np.ndarray, pred: np.ndarray) -> dict:
    labels = list(range(len(CLASSES)))
    pr, rc, f1, sup = precision_recall_fscore_support(y, pred, labels=labels, zero_division=0)
    return {
        "rows": int(len(y)),
        "macro_f1": float(f1_score(y, pred, labels=labels, average="macro", zero_division=0)),
        "per_class": {c: {"precision": round(float(pr[i]), 4), "recall": round(float(rc[i]), 4),
                          "f1": round(float(f1[i]), 4), "support": int(sup[i])} for i, c in enumerate(CLASSES)},
        "confusion_matrix": {"labels": list(CLASSES), "rows_true_cols_pred": confusion_matrix(y, pred, labels=labels).tolist()},
    }
