"""
Phase 4B evaluation, at SESSION level (plan steps 7 and 8; Phase 9 metrics).

A session counts as malicious if any of its events belongs to an attack class (Phase 3's session label).
A session is flagged if its running score reaches the threshold at some event.

Reported for every model:
    test         known attack families: PR-AUC, ROC-AUC, recall, false-alarm rate, false alerts per 1,000
                 legitimate sessions, precision, F1, MCC; 95% intervals resampling whole runs
    test_unseen  held-out families: recall, and PR-AUC against the test split's non-malicious sessions
    faults       fault set: recall on sessions that contain a SUCCESSFUL breach
    detection delay  events (and seconds) from the first malicious event to the alert
    duplicates   results without sessions identical to a training session
    short sessions   one-event sessions separately (a sequence model has almost nothing to judge there)
and, given the Phase 4A model, which malicious sessions the GRU catches that XGBoost misses (prepares E7).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, f1_score, matthews_corrcoef, roc_auc_score

from .scoring import first_alert, running, session_scores
from .sequence_dataset import SeqData

ATTACK_STEP = (2, 3, 4)          # indices of the attack classes in CLASSES (step_labels)


def _safe(fn, y, s):
    return float(fn(y, s)) if len(np.unique(y)) == 2 else None


def session_point(y: np.ndarray, s: np.ndarray, thr: float) -> dict:
    y = np.asarray(y); pred = (np.asarray(s) >= thr).astype(int)
    tp = int(((pred == 1) & (y == 1)).sum()); fp = int(((pred == 1) & (y == 0)).sum())
    fn = int(((pred == 0) & (y == 1)).sum()); tn = int(((pred == 0) & (y == 0)).sum())
    far = fp / (fp + tn) if fp + tn else None
    return {"sessions": int(len(y)), "malicious": int(y.sum()),
            "pr_auc": _safe(average_precision_score, y, s), "roc_auc": _safe(roc_auc_score, y, s),
            "recall": tp / (tp + fn) if tp + fn else None, "false_alarm_rate": far,
            "false_alerts_per_1000_legitimate_sessions": far * 1000 if far is not None else None,
            "precision": tp / (tp + fp) if tp + fp else None,
            "f1": float(f1_score(y, pred, zero_division=0)) if y.sum() else None,
            "mcc": float(matthews_corrcoef(y, pred)) if len(np.unique(y)) == 2 else None,
            "tp": tp, "fp": fp, "fn": fn, "tn": tn}


def bootstrap(df: pd.DataFrame, s: np.ndarray, thr: float, n: int = 1000, seed: int = 0) -> dict:
    """95% intervals resampling whole runs (sessions of one run are not independent)."""
    y = df["label_binary"].to_numpy()
    groups = pd.Series(np.arange(len(df))).groupby(df["run_id"].to_numpy()).apply(lambda x: x.to_numpy()).tolist()
    rng = np.random.default_rng(seed)
    acc = {"pr_auc": [], "recall": [], "false_alarm_rate": []}
    for _ in range(n):
        idx = np.concatenate([groups[i] for i in rng.integers(0, len(groups), len(groups))])
        m = session_point(y[idx], s[idx], thr)
        for k in acc:
            if m[k] is not None:
                acc[k].append(m[k])
    return {k: [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))] if len(v) > 20 else None
            for k, v in acc.items()}


def per_family(df: pd.DataFrame, s: np.ndarray, thr: float) -> list[dict]:
    rows = []
    for fam, g in df.assign(_s=s).groupby("family"):
        mal = g["label_binary"] == 1
        rows.append({"family": fam, "sessions": int(len(g)), "malicious_sessions": int(mal.sum()),
                     "flagged_malicious": round(float((g.loc[mal, "_s"] >= thr).mean()), 4) if mal.any() else None,
                     "flagged_non_malicious": round(float((g.loc[~mal, "_s"] >= thr).mean()), 4) if (~mal).any() else None})
    return sorted(rows, key=lambda r: r["family"])


# ---------------------------------------------------------------- per-session predictions
def predict_frame(scorer, data: SeqData, method: str, thr: float, parts=("val_fit", "val_cal", "test",
                  "test_unseen", "faults")) -> tuple[pd.DataFrame, dict]:
    """One row per session with score, alert position and detection delay. Also returns per-event surprises."""
    frames, surprises = [], {}
    for p in parts:
        rows = data.part(p)
        if not len(rows):
            continue
        seqs = data.sequences(rows)
        su = scorer.surprise(seqs)
        al = first_alert(su, method, thr)
        first_mal, d_ev, d_s = [], [], []
        for seq, a in zip(seqs, al):
            hit = [i for i, c in enumerate(seq["step_labels"]) if c in ATTACK_STEP]
            fm = hit[0] if hit else -1
            first_mal.append(fm)
            if fm >= 0 and a >= 0:
                d_ev.append(a - fm)
                t = np.cumsum(seq["dts"])
                d_s.append(float(t[a] - t[fm]))
            else:
                d_ev.append(np.nan); d_s.append(np.nan)
        f = rows.copy()
        f["score"] = session_scores(su, method)
        f["alert_index"] = al
        f["first_malicious_index"] = first_mal
        f["delay_events"] = d_ev
        f["delay_seconds"] = d_s
        f["mean_surprise"] = [float(np.mean(x)) for x in su]
        frames.append(f)
        for k, x in zip(rows["session_key"], su):
            surprises[(p, k)] = x
    return pd.concat(frames, ignore_index=True), surprises


def delay_summary(f: pd.DataFrame) -> dict:
    d = f[(f["label_binary"] == 1) & (f["alert_index"] >= 0) & f["delay_events"].notna()]
    if not len(d):
        return {"detected_sessions": 0}
    ev, sec = d["delay_events"].to_numpy(), d["delay_seconds"].to_numpy()
    return {"detected_sessions": int(len(d)), "median_events": float(np.median(ev)), "mean_events": float(ev.mean()),
            "share_at_or_before_first_malicious_event": float((ev <= 0).mean()),
            "share_within_3_events": float((ev <= 3).mean()), "median_seconds": float(np.median(sec)),
            "p90_events": float(np.percentile(ev, 90))}


def report(name: str, pf: pd.DataFrame, thr: float, method: str, n_boot: int = 1000) -> dict:
    rep = {"model": name, "method": method, "alert_threshold": thr}
    test = pf[pf["part"] == "test"]
    s = test["score"].to_numpy()
    rep["test"] = {**session_point(test["label_binary"].to_numpy(), s, thr),
                   "ci95": bootstrap(test, s, thr, n_boot) if n_boot else None,
                   "per_family": per_family(test, s, thr), "detection_delay": delay_summary(test)}
    nd = test[~(test["duplicate_of_train"] & (test["label_binary"] == 0))]
    rep["test"]["without_duplicates_of_training"] = session_point(nd["label_binary"].to_numpy(), nd["score"].to_numpy(), thr)
    rep["test"]["by_length"] = {
        lab: session_point(g["label_binary"].to_numpy(), g["score"].to_numpy(), thr)
        for lab, g in (("one_event", test[test["length"] == 1]), ("two_or_more_events", test[test["length"] >= 2]))
        if len(g)}

    un = pf[pf["part"] == "test_unseen"]
    if len(un):
        mal = un[un["label_binary"] == 1]
        both = pd.concat([mal, test[test["label_binary"] == 0]])
        bs = both["score"].to_numpy()
        rep["test_unseen"] = {"malicious_sessions": int(len(mal)),
                              "recall": float((mal["score"] >= thr).mean()) if len(mal) else None,
                              "vs_test_non_malicious": session_point(both["label_binary"].to_numpy(), bs, thr),
                              "ci95": bootstrap(both, bs, thr, n_boot) if n_boot else None,
                              "per_family": per_family(un, un["score"].to_numpy(), thr),
                              "detection_delay": delay_summary(un)}

    fa = pf[pf["part"] == "faults"]
    if len(fa):
        br = fa[fa["breach"]]
        rep["faults"] = {**session_point(fa["label_binary"].to_numpy(), fa["score"].to_numpy(), thr),
                         "sessions_with_successful_breach": int(len(br)),
                         "recall_on_breach_sessions": float((br["score"] >= thr).mean()) if len(br) else None,
                         "per_family": per_family(fa, fa["score"].to_numpy(), thr)}
    return rep


def operating_points(pf: pd.DataFrame, targets=(0.001, 0.005, 0.01, 0.02, 0.05)) -> list[dict]:
    """Thresholds from other false-alarm targets on val_cal, applied unchanged to test, unseen and faults."""
    from .scoring import choose_threshold
    vc = pf[pf["part"] == "val_cal"]
    test, un, fa = (pf[pf["part"] == p] for p in ("test", "test_unseen", "faults"))
    out = []
    for t in targets:
        thr = choose_threshold(vc["score"].to_numpy(), vc["label_binary"].to_numpy(), t)
        m = session_point(test["label_binary"].to_numpy(), test["score"].to_numpy(), thr)
        um = un[un["label_binary"] == 1]
        br = fa[fa["breach"]] if len(fa) else fa
        out.append({"rule": f"FAR {t:.1%} on val_cal", "target": t, "threshold": thr, "recall": m["recall"],
                    "false_alarm_rate": m["false_alarm_rate"], "precision": m["precision"], "f1": m["f1"],
                    "false_alerts": m["fp"],
                    "unseen_recall": float((um["score"] >= thr).mean()) if len(um) else None,
                    "breach_recall": float((br["score"] >= thr).mean()) if len(br) else None})
    return out


# ---------------------------------------------------------------- comparison with Phase 4A (prepares E7)
def xgb_session_alerts(xgb_dir: str | Path, dataset_dir: str | Path) -> tuple[pd.DataFrame, str, float]:
    """Per session: highest calibrated XGBoost probability over its requests, and whether XGBoost alerted."""
    from ..xgboost.evaluate import _cal_proba, load_model
    xdir = Path(xgb_dir)
    meta, cols, m = load_model(xdir)
    thr = json.loads((xdir / "threshold.json").read_text())["alert_threshold"]
    frames = []
    # the main dataset and the fault set are separate recordings: the same session name can occur in both
    # (e.g. an anonymous session of the same source address), so sessions are matched on (source, name)
    for source, csv in (("main", Path(dataset_dir) / "xgb_features.csv"),
                        ("faults", Path(dataset_dir) / "eval_faults" / "xgb_features.csv")):
        if csv.exists():
            df = pd.read_csv(csv, low_memory=False, usecols=lambda c: c in set(cols) | {"session_key"})
            df["p"] = _cal_proba(xdir, m, df, cols)
            g = df.groupby("session_key")["p"].max().rename("xgb_max_p").reset_index()
            g["source"] = source
            frames.append(g)
    x = pd.concat(frames, ignore_index=True)
    x["xgb_alert"] = x["xgb_max_p"] >= thr
    return x, meta["model_version"], thr


def with_xgb(pf: pd.DataFrame, xg: pd.DataFrame) -> pd.DataFrame:
    """Per-session GRU predictions joined with XGBoost's session verdicts (one row per GRU session)."""
    p = pf.assign(source=np.where(pf["part"] == "faults", "faults", "main"))
    j = p.merge(xg, on=["source", "session_key"], how="left", validate="one_to_one")
    return j


def compare_with_xgb(pf: pd.DataFrame, xg: pd.DataFrame) -> dict:
    j = with_xgb(pf, xg)
    out = {"sessions_without_xgb_rows": int(j["xgb_alert"].isna().sum())}
    j = j[j["xgb_alert"].notna()]
    j["xgb_alert"] = j["xgb_alert"].astype(bool)
    j["gru_alert"] = j["alert_index"] >= 0
    for p in ("test", "test_unseen", "faults"):
        g = j[j["part"] == p]
        if not len(g):
            continue
        mal = g[g["label_binary"] == 1] if p != "faults" else g[g["breach"]]
        neg = g[g["label_binary"] == 0]
        fam = []
        for f, h in mal.groupby("family"):
            fam.append({"family": f, "malicious_sessions": int(len(h)),
                        "both": int((h.gru_alert & h.xgb_alert).sum()), "only_gru": int((h.gru_alert & ~h.xgb_alert).sum()),
                        "only_xgb": int((~h.gru_alert & h.xgb_alert).sum()), "neither": int((~h.gru_alert & ~h.xgb_alert).sum())})
        out[p] = {"what": "sessions with a successful breach" if p == "faults" else "malicious sessions",
                  "sessions": int(len(mal)),
                  "gru_recall": float(mal.gru_alert.mean()) if len(mal) else None,
                  "xgb_recall": float(mal.xgb_alert.mean()) if len(mal) else None,
                  "either_recall": float((mal.gru_alert | mal.xgb_alert).mean()) if len(mal) else None,
                  "only_gru": int((mal.gru_alert & ~mal.xgb_alert).sum()),
                  "gru_false_alarm_rate": float(neg.gru_alert.mean()) if len(neg) else None,
                  "xgb_false_alarm_rate": float(neg.xgb_alert.mean()) if len(neg) else None,
                  "either_false_alarm_rate": float((neg.gru_alert | neg.xgb_alert).mean()) if len(neg) else None,
                  "per_family": fam}
    return out


def alert_triggers(scorer, data: SeqData, method: str, thr: float, parts=("test", "test_unseen", "faults"),
                   top: int = 12) -> dict:
    """
    What set off each alert: the event that raised the running score over the threshold, with the event before it,
    and whether that happened before the first malicious event of the session (which would mean the model reacts
    to something other than the attack). For attack sessions, and for the false alarms on the test split.
    """
    import collections
    inv = {v: k for k, v in data.vocab.tokens.items()}

    def trig(s, i):
        prev = inv.get(s["tokens"][i - 1], "?") if i > 0 else "START"
        return f"{prev} -> {inv.get(s['tokens'][i], '?')}"

    out = {}
    for p in parts:
        rows = data.part(p)
        if not len(rows):
            continue
        mal = rows[rows["label_binary"] == 1]
        seqs = data.sequences(mal)
        su = scorer.surprise(seqs)
        cnt, alerted, before = collections.Counter(), 0, 0
        for s, x, fam in zip(seqs, su, mal["family"]):
            hit = np.flatnonzero(running(x, method) >= thr)
            if not len(hit):
                continue
            i = int(hit[0]); alerted += 1
            fm = next((j for j, c in enumerate(s["step_labels"]) if c in ATTACK_STEP), -1)
            phase = "before the attack" if i < fm else "during the attack"
            before += i < fm
            cnt[(fam, trig(s, i), phase)] += 1
        res = {"attack_sessions": int(len(mal)), "alerted": alerted, "alerted_before_attack_started": before,
               "top_triggers": [{"family": f, "trigger": t, "phase": ph, "sessions": n}
                                for (f, t, ph), n in cnt.most_common(top)]}
        if p == "test":
            neg = rows[rows["label_binary"] == 0]
            ns = data.sequences(neg)
            fc = collections.Counter()
            for s, x, fam in zip(ns, scorer.surprise(ns), neg["family"]):
                hit = np.flatnonzero(running(x, method) >= thr)
                if len(hit):
                    fc[(fam, trig(s, int(hit[0])))] += 1
            res["false_alarm_triggers"] = [{"family": f, "trigger": t, "sessions": n} for (f, t), n in fc.most_common(top)]
        out[p] = res
    return out


def example_timelines(pf: pd.DataFrame, surprises: dict, data: SeqData, method: str, k: int = 3) -> list[dict]:
    """A few test sessions (normal, flagged attack, missed attack) with per-event surprise, for a figure."""
    inv = {v: kk for kk, v in data.vocab.tokens.items()}
    test = pf[(pf["part"] == "test") & (pf["length"] >= 8)]
    picks = []
    rng = np.random.default_rng(0)
    for lab, cond in (("normal", test["label_class"] == "normal"),
                      ("attack, flagged", (test["label_binary"] == 1) & (test["alert_index"] >= 0)),
                      ("attack, missed", (test["label_binary"] == 1) & (test["alert_index"] < 0))):
        g = test[cond & (test["length"] <= 40)]
        if not len(g):
            continue
        r = g.iloc[int(rng.integers(0, len(g)))]
        su = surprises[("test", r["session_key"])]
        seq = data.seqs[int(r["idx"])]
        picks.append({"kind": lab, "family": r["family"], "session_key": r["session_key"],
                      "events": [inv.get(t, "?") for t in seq["tokens"]], "step_labels": seq["step_labels"],
                      "surprise": [float(x) for x in su], "running": [float(x) for x in running(su, method)]})
    return picks
