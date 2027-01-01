"""
Phase 5: gather each session's evidence from a Phase 3 dataset (steps 1-3), as the live system would receive it.

    XGBoost    calibrated probability of every request (xgb_features.csv) -> highest per session, requests over threshold
    GRU        the session's events scored by the saved GRU (GRUDetector, the same code the dashboard uses)
    rules      every rule on every event in time order (Phase 4C apply_rules): violations, refused requests, SESS-01
    sensitivity  the most sensitive route the session touched, from the backend's route registry

Sessions are matched on (source, session_key): the main data and the fault set are separate recordings.
"""
from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd

from .engine import SENS_RANK, Evidence, GRUOutput, RulesOutput, XGBOutput

RANK_SENS = {v: k for k, v in SENS_RANK.items()}


def route_sensitivity():
    """fusion/sensitivity.py OVERRIDES first, then the backend's hand-written table (security/event_schema.py,
    classify_route); the value recorded in the event when the backend cannot be imported."""
    from .sensitivity import OVERRIDES
    try:
        from ..common import setup_signing_env
        setup_signing_env()
        from security.event_schema import classify_route
    except Exception:                                    # pragma: no cover - backend not importable
        classify_route = None

    def sens(e: dict) -> str:
        t = e.get("endpoint_template")
        if t and t in OVERRIDES:
            return OVERRIDES[t]
        if t and classify_route is not None:
            return classify_route(t).sensitivity
        return e.get("route_sensitivity") or "low"
    return sens


def request_sensitivity(events: dict[str, list[dict]]) -> dict:
    """(source, request_id) -> sensitivity of the request's route (backend registry)."""
    sens, out = route_sensitivity(), {}
    for source, evs in events.items():
        for e in evs:
            if e.get("request_id") and e.get("endpoint_template"):
                k = (source, e["request_id"])
                out[k] = max(out.get(k, "low"), sens(e), key=lambda x: SENS_RANK.get(x, 0))
    return out


def xgb_by_session(xgb_dir: Path, dataset: Path, req_sens: dict | None = None) -> tuple[pd.DataFrame, str, float]:
    from ..models.xgboost.evaluate import _cal_proba, load_model
    meta, cols, m = load_model(xgb_dir)
    thr = float(json.loads((xgb_dir / "threshold.json").read_text())["alert_threshold"])
    frames = []
    for source, csv in (("main", dataset / "xgb_features.csv"), ("faults", dataset / "eval_faults" / "xgb_features.csv")):
        if csv.exists():
            df = pd.read_csv(csv, low_memory=False, usecols=lambda c: c in set(cols) | {"session_key", "request_id"})
            df["p"] = _cal_proba(xgb_dir, m, df, cols)
            g = df.groupby("session_key")["p"].agg(xgb_max_p="max", xgb_n_over=lambda s: int((s >= thr).sum()),
                                                  xgb_requests="size").reset_index()
            top = df.loc[df.groupby("session_key")["p"].idxmax(), ["session_key", "request_id"]]
            top["suspicious_sensitivity"] = [(req_sens or {}).get((source, r)) for r in top["request_id"]]
            g = g.merge(top[["session_key", "suspicious_sensitivity"]], on="session_key", how="left")
            g["source"] = source
            frames.append(g)
    return pd.concat(frames, ignore_index=True), meta["model_version"], thr


def gru_by_session(gru_dir: Path, events: dict[str, list[dict]], batch: int = 256) -> tuple[pd.DataFrame, str, float]:
    from ..models.gru.predict import GRUDetector
    from ..models.gru.scoring import session_scores
    det = GRUDetector(gru_dir)
    rows = []
    for source, evs in events.items():
        by = defaultdict(list)
        for e in evs:
            by[e["session_key"]].append(e)
        keys = list(by)
        for i in range(0, len(keys), batch):
            ks = keys[i:i + batch]
            seqs = [det.to_sequence(by[k]) for k in ks]
            su = det.scorer.surprise([s for s, _ in seqs])
            for k, sc, (_, unk) in zip(ks, session_scores(su, det.method), seqs):
                rows.append({"source": source, "session_key": k, "gru_score": float(sc), "gru_unknown": int(unk)})
    return pd.DataFrame(rows), det.meta["model_version"], det.threshold


def sensitivity_by_session(events: dict[str, list[dict]]) -> pd.DataFrame:
    sens = route_sensitivity()
    best = {}
    for source, evs in events.items():
        for e in evs:
            k = (source, e["session_key"])
            best[k] = max(best.get(k, 0), SENS_RANK.get(sens(e), 0))
    return pd.DataFrame([{"source": s, "session_key": k, "max_sensitivity": RANK_SENS[r]} for (s, k), r in best.items()])


def violations_by_session(res: pd.DataFrame) -> dict:
    v = res[res["result"] == "violation"]
    out = defaultdict(list)
    for r in v.itertuples(index=False):
        out[(r.source, r.session_key)].append({"rule_id": r.rule_id, "request_id": r.request_id, "observed": r.observed})
    return out


def collect(dataset: str | Path, xgb_dir: str | Path, gru_dir: str | Path, log=print) -> tuple[pd.DataFrame, dict]:
    """One row per session: labels (Phase 3), the three detectors' outputs, sensitivity. Also returns versions."""
    from ..context_rules.evaluate import apply_rules, read_events, with_session_labels
    from ..context_rules.rule_engine import default_engine
    from ..models.gru.sequence_dataset import load_sequences
    dataset, xgb_dir, gru_dir = Path(dataset), Path(xgb_dir), Path(gru_dir)
    events = read_events(dataset)
    frame = load_sequences(dataset).frame
    log(f"  {sum(len(v) for v in events.values()):,} events, {len(frame):,} sessions")
    log("  context rules")
    res, sess, _ = apply_rules(default_engine(), events)
    s = with_session_labels(sess, frame)
    runs = frame.assign(source=np.where(frame["part"] == "faults", "faults", "main"))[["source", "session_key", "run_id"]]
    s = s.merge(runs, on=["source", "session_key"], how="left", validate="one_to_one")
    vio = violations_by_session(res) if len(res) else {}
    log("  XGBoost")
    x, xv, xt = xgb_by_session(xgb_dir, dataset, request_sensitivity(events))
    log("  GRU")
    g, gv, gt = gru_by_session(gru_dir, events)
    sens = sensitivity_by_session(events)
    j = (s.merge(x, on=["source", "session_key"], how="left", validate="one_to_one")
          .merge(g, on=["source", "session_key"], how="left", validate="one_to_one")
          .merge(sens, on=["source", "session_key"], how="left", validate="one_to_one"))
    j["max_sensitivity"] = j["max_sensitivity"].fillna("low")
    j["violations"] = [vio.get((a, b), []) for a, b in zip(j["source"], j["session_key"])]
    versions = {"xgb": xv, "gru": gv, "rules": "context_rules", "xgb_threshold": xt, "gru_threshold": gt}
    return j, versions


def to_evidence(r, versions: dict) -> Evidence:
    """A collected row -> what the engine receives. A detector without output for the session stays None."""
    n = int(r["events"])
    xgb = None if pd.isna(r.get("xgb_max_p")) else XGBOutput(float(r["xgb_max_p"]), int(r["xgb_n_over"]),
                                                              versions["xgb_threshold"], versions["xgb"], n)
    gru = None if pd.isna(r.get("gru_score")) else GRUOutput(float(r["gru_score"]), versions["gru_threshold"], versions["gru"], n)
    rules = RulesOutput(int(r["n_violation"]), int(r["n_blocked"]), bool(r["sess01"]), list(r["violations"]),
                        versions["rules"], n)
    ss = r.get("suspicious_sensitivity")
    return Evidence(str(r["session_key"]), n, str(r["max_sensitivity"]), None if pd.isna(ss) else str(ss), xgb, gru, rules)


def feature_matrix(j: pd.DataFrame, versions: dict) -> pd.DataFrame:
    """Model features (engine.features) for every session; NaN where a detector has no output."""
    from .engine import features
    return pd.DataFrame([features(to_evidence(r, versions)) for r in j.to_dict("records")], index=j.index)
