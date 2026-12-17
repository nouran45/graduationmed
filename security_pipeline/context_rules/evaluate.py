"""
Phase 4C evaluation helpers (experiment E6, and the comparison that prepares E8).

The rules are not trained, so nothing is fitted on any split; they are applied to every event of the dataset
(both batches) and of the fault set. Results are still also reported per split (test, test_unseen, fault set) so
that they line up with Phase 4A and 4B.

Ground truth used:
    label_class / family        per event and session (Phase 3)
    violation_succeeded         per event: the request really broke an access rule (fault set only)
"""
from __future__ import annotations

import json
import time
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd

from .rule_engine import RESULTS, VIOLATION, RuleEngine
from .session_rules import SessionTracker

MALICIOUS = ("authentication_abuse", "unauthorized_access", "api_abuse")


def _ts(e: dict) -> float:
    return datetime.fromisoformat(str(e["timestamp"]).replace("Z", "+00:00")).timestamp()


def read_events(dataset: str | Path) -> dict[str, list[dict]]:
    """{'main': [...], 'faults': [...]} from events_labeled.jsonl of the dataset and of its eval_faults folder."""
    d = Path(dataset)
    out = {}
    for source, p in (("main", d / "events_labeled.jsonl"), ("faults", d / "eval_faults" / "events_labeled.jsonl")):
        if p.exists():
            with p.open() as f:
                out[source] = [json.loads(line) for line in f if line.strip()]
    if "main" not in out:
        raise SystemExit(f"{d / 'events_labeled.jsonl'} not found: is this a dataset built by Phase 3?")
    return out


def apply_rules(engine: RuleEngine, events: dict[str, list[dict]]) -> tuple[pd.DataFrame, pd.DataFrame, dict]:
    """
    Run every rule on every event, session by session in time order (as it would run live).
    Returns (rule results, one row per session, timing).
    """
    rows, sessions, n_events, t_total = [], [], 0, 0.0
    for source, evs in events.items():
        by = defaultdict(list)
        for e in evs:
            by[e["session_key"]].append(e)
        for key, es in by.items():
            es.sort(key=lambda e: (e["timestamp"], e.get("seq", 0)))
            tr = SessionTracker(key)
            counts = dict.fromkeys(RESULTS, 0)
            for e in es:
                ts = _ts(e)
                t0 = time.perf_counter()
                res = [r for r in (engine.check(e), tr.update(e, ts)) if r is not None]
                t_total += time.perf_counter() - t0
                n_events += 1
                for r in res:
                    counts[r.result] += 1
                    rows.append({"source": source, **r.to_dict(), "details": json.dumps(r.details) if r.details else "",
                                 "run_id": e.get("run_id"), "family": e.get("family"), "label_class": e.get("label_class"),
                                 "malicious_event": e.get("label_class") in MALICIOUS,
                                 "violation_succeeded": bool(e.get("violation_succeeded")), "actor_role": e.get("actor_role")})
            s = tr.summary()
            sessions.append({"source": source, "session_key": key, **{f"n_{k}": v for k, v in counts.items()},
                             "sess01": s["flagged"], "address_changes": s["address_changes"], "alternating": s["alternating"],
                             "events": len(es), "breach_events": sum(bool(e.get("violation_succeeded")) for e in es)})
    timing = {"events": n_events, "ms_per_event": 1000 * t_total / max(n_events, 1)}
    return pd.DataFrame(rows), pd.DataFrame(sessions), timing


def with_session_labels(sess: pd.DataFrame, frame: pd.DataFrame) -> pd.DataFrame:
    """Add split, family and labels from the Phase 3 session table (as loaded for Phase 4B)."""
    f = frame.assign(source=np.where(frame["part"] == "faults", "faults", "main"))[
        ["source", "session_key", "part", "family", "label_class", "label_binary", "breach", "anonymous", "length"]]
    j = f.merge(sess, on=["source", "session_key"], how="left", validate="one_to_one")
    for c in [c for c in j.columns if c.startswith("n_")] + ["address_changes", "events", "breach_events"]:
        j[c] = j[c].fillna(0).astype(int)
    for c in ("sess01", "alternating"):
        j[c] = j[c].fillna(False).astype(bool)
    j["rules_violation"] = j["n_violation"] > 0
    j["rules_blocked"] = j["n_blocked"] > 0
    j["rules_alert"] = j["rules_violation"] | j["sess01"]          # what the rules report as an alert
    return j


# ---------------------------------------------------------------- metrics
def outcome_table(res: pd.DataFrame) -> list[dict]:
    """Per rule: how many events gave each result, for legitimate and attack traffic, main data and fault set."""
    out = []
    for (rule, source, mal), g in res.groupby(["rule_id", "source", "malicious_event"]):
        c = g["result"].value_counts()
        out.append({"rule_id": rule, "source": source, "traffic": "attack" if mal else "legitimate",
                    **{k: int(c.get(k, 0)) for k in RESULTS}})
    return sorted(out, key=lambda r: (r["rule_id"], r["source"], r["traffic"]))


def breach_requests(res: pd.DataFrame, events: dict[str, list[dict]]) -> dict:
    """Request level: of the requests that really broke an access rule, how many did the rules mark as a violation?"""
    truth = {(s, e["request_id"]): e.get("family") for s, evs in events.items() for e in evs
             if e.get("violation_succeeded") and e.get("request_id")}
    flagged = {(s, r) for s, r in res.loc[res["result"] == VIOLATION, ["source", "request_id"]].itertuples(index=False)}
    fam = defaultdict(lambda: [0, 0])
    for k, f in truth.items():
        fam[f][0] += 1
        fam[f][1] += k in flagged
    false = res[(res["result"] == VIOLATION) & ~res.apply(lambda r: (r["source"], r["request_id"]) in truth, axis=1)]
    return {"breach_requests": len(truth), "detected": int(sum(k in flagged for k in truth)),
            "recall": (sum(k in flagged for k in truth) / len(truth)) if truth else None,
            "per_family": [{"family": f, "breach_requests": n, "detected": d, "recall": d / n} for f, (n, d) in sorted(fam.items())],
            "violations_without_a_real_breach": int(len(false)),
            "false_violation_examples": false[["source", "rule_id", "family", "label_class", "observed", "endpoint"]].head(20).to_dict("records")}


def _rate(x: pd.Series):
    return float(x.mean()) if len(x) else None


def session_metrics(s: pd.DataFrame) -> dict:
    """Session level, per split. Attack = malicious session (fault set: session with a successful breach)."""
    out = {}
    parts = {"all_main": s[s["part"] != "faults"], "test": s[s["part"] == "test"],
             "test_unseen": s[s["part"] == "test_unseen"], "faults": s[s["part"] == "faults"]}
    for name, g in parts.items():
        if not len(g):
            continue
        att = g[g["breach"]] if name == "faults" else g[g["label_binary"] == 1]
        leg = g[g["label_binary"] == 0]
        signed = leg[~leg["anonymous"]]
        out[name] = {"attack_sessions": int(len(att)), "legitimate_sessions": int(len(leg)),
                     "attack_with_violation": _rate(att["rules_violation"]), "attack_with_sess01": _rate(att["sess01"]),
                     "attack_with_alert": _rate(att["rules_alert"]), "attack_with_blocked_attempt": _rate(att["rules_blocked"]),
                     "legitimate_with_violation": _rate(leg["rules_violation"]),
                     "legitimate_signed_in_with_sess01": _rate(signed["sess01"]),
                     "legitimate_with_alert": _rate(leg["rules_alert"]),
                     "legitimate_with_blocked_attempt": _rate(leg["rules_blocked"]),
                     "sessions_with_unknown": int((g["n_unknown"] > 0).sum())}
    return out


def per_family(s: pd.DataFrame) -> list[dict]:
    rows = []
    for (src, fam), g in s.groupby([np.where(s["part"] == "faults", "faults", "main"), "family"]):
        att = g[g["breach"]] if src == "faults" else g[g["label_binary"] == 1]
        leg = g[g["label_binary"] == 0]
        rows.append({"source": src, "family": fam, "sessions": int(len(g)), "attack_sessions": int(len(att)),
                     "violation": _rate(att["rules_violation"]), "sess01": _rate(att["sess01"]),
                     "blocked_attempt": _rate(att["rules_blocked"]),
                     "legitimate_flagged": _rate(leg["rules_alert"]) if len(leg) else None,
                     "legitimate_with_blocked": _rate(leg["rules_blocked"]) if len(leg) else None})
    return rows


def compare(s: pd.DataFrame, xgb: pd.DataFrame | None, gru: pd.DataFrame | None) -> tuple[dict, pd.DataFrame]:
    """Rules, XGBoost (Phase 4A) and GRU (Phase 4B) on the same sessions; an alert from any of them counts for 'all'."""
    j = s.copy()
    if xgb is not None:
        j = j.merge(xgb[["source", "session_key", "xgb_alert"]], on=["source", "session_key"], how="left")
        j["xgb_alert"] = j["xgb_alert"].fillna(False).astype(bool)
    if gru is not None:
        g = gru.assign(source=np.where(gru["part"] == "faults", "faults", "main"), gru_alert=gru["alert_index"] >= 0)
        j = j.merge(g[["source", "session_key", "gru_alert"]], on=["source", "session_key"], how="left")
        j["gru_alert"] = j["gru_alert"].fillna(False).astype(bool)
    det = {"Context rules": j["rules_alert"]}
    if xgb is not None:
        det["XGBoost"] = j["xgb_alert"]
    if gru is not None:
        det["GRU"] = j["gru_alert"]
    if xgb is not None and gru is not None:
        det["XGBoost + GRU"] = j["xgb_alert"] | j["gru_alert"]
        det["All three"] = j["xgb_alert"] | j["gru_alert"] | j["rules_alert"]
    out = {"detectors": list(det)}
    for part in ("test", "test_unseen", "faults"):
        m = (j["part"] == part).to_numpy()
        if not m.any():
            continue
        att = (j["breach"] if part == "faults" else j["label_binary"] == 1).to_numpy() & m
        leg = (j["label_binary"] == 0).to_numpy() & m
        others = np.zeros(len(j), dtype=bool)
        for k in ("xgb_alert", "gru_alert"):
            if k in j:
                others |= j[k].to_numpy()
        out[part] = {"attack_sessions": int(att.sum()), "legitimate_sessions": int(leg.sum()),
                     "recall": {k: float(v.to_numpy()[att].mean()) if att.any() else None for k, v in det.items()},
                     "false_alarm_rate": {k: float(v.to_numpy()[leg].mean()) if leg.any() else None for k, v in det.items()},
                     "only_rules": int((j["rules_alert"].to_numpy() & ~others & att).sum())}
        fam = []
        for f in sorted(set(j.loc[att, "family"])):
            fm = att & (j["family"] == f).to_numpy()
            fam.append({"family": f, "sessions": int(fm.sum()), **{k: float(v.to_numpy()[fm].mean()) for k, v in det.items()}})
        out[part]["per_family"] = fam
    return out, j
