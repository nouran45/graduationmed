"""
Phase 5: learn the combiner's weights and thresholds (step 6), on validation sessions only.

Why validation: XGBoost and the GRU were trained on the training split, so their scores there are better than they
will ever be on new traffic. On validation they behave as on unseen sessions.

For each set of available detectors (7 sets: all three, any two, each alone) one logistic regression is fitted on
the standardised features (engine.FEATURES). Its thresholds come from out-of-fold probabilities (5 folds, grouped by
run, so no run is scored by a model that saw it), then the model is refitted on all validation sessions:

    watch (medium)   the lowest threshold that at most 3% of honest validation sessions reach
    alert (high)     the same with 1%                                                              (Phase 4A's rule)

fusion_v1 used 1% (medium) and 0.1% (high); the two thresholds ended up so close that medium was almost never used.

Attack sessions are the malicious ones (label_binary). The fault set is never used here: it is evaluation only.
"""
from __future__ import annotations

from itertools import combinations

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold

from .engine import DETECTORS, Combiner, variant_features, variant_name

TARGET_MEDIUM, TARGET_HIGH = 0.03, 0.01
VARIANTS = [c for k in (3, 2, 1) for c in combinations(DETECTORS, k)]


def choose_threshold(p: np.ndarray, y: np.ndarray, target: float) -> float:
    """Lowest threshold whose share of flagged honest sessions stays at or below target."""
    neg = np.sort(np.asarray(p)[np.asarray(y) == 0])[::-1]
    if not len(neg):
        raise ValueError("no honest sessions to set the threshold on")
    k = min(int(np.floor(target * len(neg))), len(neg) - 1)
    return float(np.nextafter(neg[k], np.inf))


def _fit(X: np.ndarray, y: np.ndarray, C: float) -> tuple[np.ndarray, np.ndarray, LogisticRegression]:
    mu, sd = X.mean(0), X.std(0)
    sd = np.where(sd > 1e-9, sd, 1.0)
    m = LogisticRegression(C=C, max_iter=2000).fit((X - mu) / sd, y)
    return mu, sd, m


def fit_variant(F: pd.DataFrame, y: np.ndarray, groups: np.ndarray, available: tuple, C: float = 1.0,
                folds: int = 5) -> tuple[Combiner, dict]:
    cols = variant_features(available)
    ok = F[cols].notna().all(axis=1).to_numpy()
    X, yy, gg = F.loc[ok, cols].to_numpy(float), y[ok], groups[ok]
    if len(set(yy)) < 2:
        raise ValueError(f"{variant_name(available)}: validation data needs both attack and honest sessions")
    oof = np.zeros(len(yy))
    for tr, te in GroupKFold(n_splits=min(folds, len(set(gg)))).split(X, yy, gg):
        if len(set(yy[tr])) < 2:
            raise ValueError("a fold has only one class; the validation split is too small")
        mu, sd, m = _fit(X[tr], yy[tr], C)
        oof[te] = m.predict_proba((X[te] - mu) / sd)[:, 1]
    tm, th = choose_threshold(oof, yy, TARGET_MEDIUM), choose_threshold(oof, yy, TARGET_HIGH)
    mu, sd, m = _fit(X, yy, C)
    comb = Combiner(cols, mu.tolist(), sd.tolist(), m.coef_[0].tolist(), float(m.intercept_[0]), tm, max(th, tm))
    neg = oof[yy == 0]
    info = {"variant": variant_name(available), "sessions": int(len(yy)), "attack_sessions": int(yy.sum()),
            "honest_sessions": int((yy == 0).sum()), "t_medium": tm, "t_high": max(th, tm),
            "oof_false_alarm_medium": float((neg >= tm).mean()), "oof_false_alarm_high": float((neg >= max(th, tm)).mean()),
            "oof_recall_medium": float((oof[yy == 1] >= tm).mean()),
            "oof_recall_high": float((oof[yy == 1] >= max(th, tm)).mean()),
            "weights": dict(zip(cols, [round(float(w), 4) for w in m.coef_[0]]))}
    return comb, info


def fit_all(j: pd.DataFrame, F: pd.DataFrame, C: float = 1.0) -> tuple[dict, list]:
    val = j["part"].isin(["val_fit", "val_cal"]).to_numpy()
    y, groups = j.loc[val, "label_binary"].to_numpy(int), j.loc[val, "run_id"].to_numpy()
    combiners, infos = {}, []
    for av in VARIANTS:
        comb, info = fit_variant(F.loc[val], y, groups, av, C)
        combiners[variant_name(av)] = comb
        infos.append(info)
    return combiners, infos
