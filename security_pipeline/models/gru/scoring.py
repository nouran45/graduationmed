"""
From per-event surprise to an alert (plan steps 5 to 7).

Running score after event t, for each aggregation method:
    max1    the surprise of event t alone
    winK    mean surprise of the last K events (fewer at the start of a session)
    mean    mean surprise of all events so far

A session's score is the highest running score it reaches; it is flagged when that score reaches the threshold, and
the alert fires at the first event where the running score does. The method is chosen on val_fit (PR-AUC), the
threshold on val_cal (false-alarm rule), never on test data.
"""
from __future__ import annotations

import numpy as np
from sklearn.metrics import average_precision_score

METHODS = ("max1", "win3", "win5", "win10", "mean")


def running(s: np.ndarray, method: str) -> np.ndarray:
    s = np.asarray(s, dtype=float)
    if method == "max1":
        return s
    c = np.cumsum(np.r_[0.0, s])
    idx = np.arange(1, len(s) + 1)
    if method == "mean":
        return c[1:] / idx
    if method.startswith("win"):
        k = int(method[3:])
        lo = np.maximum(idx - k, 0)
        return (c[idx] - c[lo]) / (idx - lo)
    raise ValueError(f"unknown method {method!r}")


def session_scores(surprises: list[np.ndarray], method: str) -> np.ndarray:
    return np.array([running(s, method).max() for s in surprises])


def first_alert(surprises: list[np.ndarray], method: str, thr: float) -> np.ndarray:
    """Index of the event that raises the alert, -1 if the session never alerts."""
    out = []
    for s in surprises:
        hit = np.flatnonzero(running(s, method) >= thr)
        out.append(int(hit[0]) if len(hit) else -1)
    return np.array(out)


def choose_method(surprises: list[np.ndarray], y: np.ndarray) -> tuple[str, dict]:
    scores = {m: float(average_precision_score(y, session_scores(surprises, m))) for m in METHODS}
    return max(scores, key=scores.get), scores


def choose_threshold(scores: np.ndarray, y: np.ndarray, target_fpr: float) -> float:
    """Lowest threshold whose share of flagged non-malicious val_cal sessions stays at or below target_fpr."""
    neg = np.sort(np.asarray(scores)[np.asarray(y) == 0])[::-1]
    if len(neg) == 0:
        raise ValueError("no non-malicious sessions to set the threshold on")
    k = min(int(np.floor(target_fpr * len(neg))), len(neg) - 1)
    return float(np.nextafter(neg[k], np.inf))
