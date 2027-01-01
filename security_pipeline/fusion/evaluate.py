"""
Phase 5 evaluation. Sessions of test, test_unseen and the fault set, each assessed by the engine at its end.

    alert            level high or critical (medium is the watch list, not an alert)
    attack session   malicious session (fault set: a session with a successful breach)
    false alarm      an honest session that gets an alert

Compared with each detector alone and with "any of the three" (Phase 4C's "All three"). Step 4 is tested by
removing one detector's output from every session and assessing again.
"""
from __future__ import annotations

import time

import numpy as np
import pandas as pd

from .engine import CRITICAL, DETECTORS, HIGH, LEVELS, LOW, MEDIUM, UNASSESSED, FusionEngine
from .evidence import to_evidence

PARTS = ("test", "test_unseen", "faults")
RANK = {UNASSESSED: -1, LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3}


def assess_all(engine: FusionEngine, j: pd.DataFrame, versions: dict, drop: str | None = None) -> tuple[list, float]:
    out, t0 = [], time.perf_counter()
    for r in j.to_dict("records"):
        ev = to_evidence(r, versions)
        if drop:
            setattr(ev, drop, None)
        out.append(engine.assess(ev))
    return out, 1000 * (time.perf_counter() - t0) / max(len(j), 1)


def with_levels(j: pd.DataFrame, assessments: list) -> pd.DataFrame:
    k = j.copy()
    k["level"] = [a.level for a in assessments]
    k["probability"] = [a.probability for a in assessments]
    k["variant"] = [a.variant for a in assessments]
    k["partial_evidence"] = [a.partial_evidence for a in assessments]
    k["by_sensitivity"] = [any(x.startswith("raised to an alert") for x in a.reasons) for a in assessments]
    k["watch_sensitive"] = [any(x.startswith("on the watch list") for x in a.reasons) for a in assessments]
    k["sess01_capped"] = [any("capped at medium" in x for x in a.reasons) for a in assessments]
    k["rank"] = k["level"].map(RANK)
    k["attack"] = np.where(k["part"] == "faults", k["breach"], k["label_binary"] == 1)
    k["honest"] = k["label_binary"] == 0
    return k


def baselines(k: pd.DataFrame, versions: dict) -> dict:
    x = (k["xgb_max_p"] >= versions["xgb_threshold"]).fillna(False).to_numpy()
    g = (k["gru_score"] >= versions["gru_threshold"]).fillna(False).to_numpy()
    r = (k["rules_violation"] | k["sess01"]).to_numpy()
    return {"XGBoost alone": x, "GRU alone": g, "Context rules alone": r, "Any of the three": x | g | r,
            "Fusion: watch list or alert": (k["rank"] >= 1).to_numpy(), "Fusion: alert": (k["rank"] >= 2).to_numpy(),
            "Fusion: critical": (k["rank"] >= 3).to_numpy()}


def _ci(flag: np.ndarray, rng: np.random.Generator, n: int) -> list | None:
    if not len(flag) or not n:
        return None
    b = rng.integers(0, len(flag), size=(n, len(flag)))
    m = flag[b].mean(1)
    return [float(np.quantile(m, 0.025)), float(np.quantile(m, 0.975))]


def split_metrics(k: pd.DataFrame, versions: dict, n_boot: int = 1000, seed: int = 0) -> dict:
    rng = np.random.default_rng(seed)
    out = {}
    B = baselines(k, versions)
    for part in PARTS:
        m = (k["part"] == part).to_numpy()
        if not m.any():
            continue
        att, hon = m & k["attack"].to_numpy(), m & k["honest"].to_numpy()
        d = {"attack_sessions": int(att.sum()), "honest_sessions": int(hon.sum()),
             "levels_attack": {l: int(((k["level"] == l).to_numpy() & att).sum()) for l in (*LEVELS, UNASSESSED)},
             "levels_honest": {l: int(((k["level"] == l).to_numpy() & hon).sum()) for l in (*LEVELS, UNASSESSED)},
             "recall": {n: (float(v[att].mean()) if att.any() else None) for n, v in B.items()},
             "false_alarm_rate": {n: (float(v[hon].mean()) if hon.any() else None) for n, v in B.items()}}
        a, w = B["Fusion: alert"], B["Fusion: watch list or alert"]
        d["ci95"] = {"recall": _ci(a[att].astype(float), rng, n_boot), "false_alarm_rate": _ci(a[hon].astype(float), rng, n_boot),
                     "watch_recall": _ci(w[att].astype(float), rng, n_boot),
                     "watch_false_alarm_rate": _ci(w[hon].astype(float), rng, n_boot),
                     "any_recall": _ci(B["Any of the three"][att].astype(float), rng, n_boot),
                     "any_false_alarm_rate": _ci(B["Any of the three"][hon].astype(float), rng, n_boot)}
        d["partial_evidence_sessions"] = int((m & k["partial_evidence"].to_numpy()).sum())
        d["raised_by_sensitivity"] = {"attack": int((att & k["by_sensitivity"].to_numpy()).sum()),
                                      "honest": int((hon & k["by_sensitivity"].to_numpy()).sum())}
        d["watch_list_sensitive"] = {"attack": int((att & k["watch_sensitive"].to_numpy()).sum()),
                                     "honest": int((hon & k["watch_sensitive"].to_numpy()).sum())}
        out[part] = d
    return out


def per_family(k: pd.DataFrame, versions: dict) -> list[dict]:
    B = baselines(k, versions)
    rows = []
    for part in PARTS:
        m = (k["part"] == part).to_numpy() & k["attack"].to_numpy()
        for f in sorted(set(k.loc[m, "family"])):
            fm = m & (k["family"] == f).to_numpy()
            rows.append({"part": part, "family": f, "sessions": int(fm.sum()),
                         **{n: float(v[fm].mean()) for n, v in B.items()}})
    return rows


def honest_by_scenario(k: pd.DataFrame, versions: dict) -> list[dict]:
    B = baselines(k, versions)
    rows = []
    m = (k["part"] == "test").to_numpy() & k["honest"].to_numpy()
    for f in sorted(set(k.loc[m, "family"])):
        fm = m & (k["family"] == f).to_numpy()
        rows.append({"family": f, "sessions": int(fm.sum()),
                     **{n: float(v[fm].mean()) for n, v in B.items() if n in ("XGBoost alone", "Context rules alone",
                                                                             "Any of the three", "Fusion: watch list or alert",
                                                                             "Fusion: alert")}})
    return rows


def sess01_check(k: pd.DataFrame) -> dict:
    """Decision 3: honest sessions flagged by SESS-01 must stay at medium or below unless other evidence adds up;
    stolen sessions (CS-1) should still reach high."""
    ev = k[k["part"].isin(PARTS)]
    hon = ev[ev["honest"] & ev["sess01"]]
    cs1 = ev[(ev["family"] == "CS-1") & ev["attack"]]
    return {"honest_with_sess01": int(len(hon)), "honest_with_sess01_levels": hon["level"].value_counts().to_dict(),
            "capped_sessions": int(ev["sess01_capped"].sum()),
            "cs1_sessions": int(len(cs1)), "cs1_levels": cs1["level"].value_counts().to_dict(),
            "cs1_high_or_above": float((cs1["rank"] >= 2).mean()) if len(cs1) else None}


def ablation(engine: FusionEngine, j: pd.DataFrame, versions: dict) -> dict:
    """Step 4 on real sessions: one detector's output removed from every session."""
    ev = j[j["part"].isin(PARTS)]
    out = {}
    for d in DETECTORS:
        a, _ = assess_all(engine, ev, versions, drop=d)
        k = with_levels(ev, a)
        row = {}
        for part in PARTS:
            m = k["part"] == part
            if not m.any():
                continue
            att, hon = m & k["attack"], m & k["honest"]
            row[part] = {"recall_medium": float((k.loc[att, "rank"] >= 1).mean()) if att.any() else None,
                         "recall_high": float((k.loc[att, "rank"] >= 2).mean()) if att.any() else None,
                         "false_alarm_medium": float((k.loc[hon, "rank"] >= 1).mean()) if hon.any() else None,
                         "false_alarm_high": float((k.loc[hon, "rank"] >= 2).mean()) if hon.any() else None}
        out[f"without {d}"] = row
    return out
