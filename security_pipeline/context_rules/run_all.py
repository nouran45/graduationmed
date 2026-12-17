"""
Phase 4C in one command: apply the context rules to a Phase 3 dataset and evaluate them (experiment E6), and compare
them with the Phase 4A (XGBoost) and Phase 4B (GRU) models on the same sessions (prepares E8).

    python -m security_pipeline.context_rules.run_all --dataset datasets/v1.1

Results go to the next numbered folder security_pipeline/artifacts/context_rules_vN (or --out). The comparison uses
the newest xgboost_vN and gru_vN folders unless --xgb / --gru are given (--no-compare skips it). No training: the run
takes seconds to a minute.

Steps
    1/5  read the events (dataset and fault set) and the Phase 3 session table
    2/5  apply every rule to every event, session by session in time order (as it would run live)
    3/5  event, request and session results; what the rules cannot judge; legitimate traffic flagged
    4/5  comparison with XGBoost and the GRU
    5/5  REPORT.md, summary.json, figures and tables
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import pandas as pd

from ..models import versioning
from ..models.gru.sequence_dataset import load_sequences
from .evaluate import (apply_rules, breach_requests, compare, outcome_table, per_family, read_events, session_metrics,
                       with_session_labels)
from .rule_engine import default_engine
from .session_rules import SPEC as SESS01


def _f(x, d=3):
    return "n/a" if x is None else f"{x:.{d}f}"


def _p(x, d=1):
    return "n/a" if x is None else f"{100 * x:.{d}f}%"


def write_report(out: Path, S: dict) -> None:
    L = [f"# Phase 4C: context rules: results (`{S['version']}`)", "",
         f"Dataset `{S['dataset']}` (both batches) and its fault set. The rules are not trained, so they are applied "
         "to every event. Relationship source: " + S["provider"] + ".", "",
         "## Rule catalog", "", "| Rule | Expected condition | Permitted relationships | Forbidden | Enforced in |", "|---|---|---|---|---|"]
    for r in S["catalog"]:
        L.append(f"| {r['rule_id']} | {r['expected']} | {', '.join(r['permitted']) or '-'} | "
                 f"{', '.join(r['forbidden'] + r['attempts']) or '-'} | {r['source']} |")
    L += ["", "## Results per rule (events)", "",
          "| Rule | Data | Traffic | pass | violation | blocked | suspicious | unknown |", "|---|---|---|---|---|---|---|---|"]
    for r in S["outcomes"]:
        L.append(f"| {r['rule_id']} | {r['source']} | {r['traffic']} | {r['pass']} | {r['violation']} | {r['blocked']} | "
                 f"{r['suspicious']} | {r['unknown']} |")
    b = S["breach_requests"]
    L += ["", "## Successful breaches (fault set), per request", "",
          f"{b['detected']} of {b['breach_requests']} requests that really broke an access rule were marked as a violation "
          f"(recall {_f(b['recall'])}). Violations without a real breach: {b['violations_without_a_real_breach']}.", "",
          "| Family | Breach requests | Detected | Recall |", "|---|---|---|---|"]
    L += [f"| {r['family']} | {r['breach_requests']} | {r['detected']} | {_f(r['recall'])} |" for r in b["per_family"]]
    L += ["", "## Sessions", "",
          "Attack = malicious session (fault set: session with a successful breach). Alert = a violation or SESS-01.", "",
          "| Split | Attack sessions | Violation | SESS-01 | Alert | Blocked attempt | Legit. sessions | Legit. with violation | Legit. signed-in with SESS-01 | Legit. with blocked attempt |",
          "|---|---|---|---|---|---|---|---|---|---|"]
    for k, m in S["sessions"].items():
        L.append(f"| {k} | {m['attack_sessions']} | {_p(m['attack_with_violation'])} | {_p(m['attack_with_sess01'])} | "
                 f"{_p(m['attack_with_alert'])} | {_p(m['attack_with_blocked_attempt'])} | {m['legitimate_sessions']} | "
                 f"{_p(m['legitimate_with_violation'])} | {_p(m['legitimate_signed_in_with_sess01'])} | {_p(m['legitimate_with_blocked_attempt'])} |")
    L += ["", "## Per family (all sessions)", "",
          "| Data | Family | Attack sessions | Violation | SESS-01 | Blocked attempt | Legit. flagged | Legit. with blocked attempt |",
          "|---|---|---|---|---|---|---|---|"]
    for r in S["per_family"]:
        L.append(f"| {r['source']} | {r['family']} | {r['attack_sessions']} | {_p(r['violation'])} | {_p(r['sess01'])} | "
                 f"{_p(r['blocked_attempt'])} | {_p(r['legitimate_flagged'])} | {_p(r['legitimate_with_blocked'])} |")
    s1 = S["sess01"]
    L += ["", "## SESS-01 (session used from a new address)", "",
          f"Signed-in sessions with an address change: attack {s1['attack_flagged']} of {s1['attack_signed_in']}, legitimate "
          f"{s1['legit_flagged']} of {s1['legit_signed_in']}. Sessions that went back to an earlier address: {s1['alternating']}. "
          f"CS-1 sessions flagged: {s1['cs1_flagged']} of {s1['cs1_sessions']}."]
    c = S.get("comparison")
    if c:
        L += ["", f"## Rules, XGBoost (`{c['xgb_version']}`) and GRU (`{c['gru_version']}`) on the same sessions", "",
              "| Split | Attack sessions | " + " | ".join(c["detectors"]) + " | Only rules |",
              "|---|---|" + "---|" * len(c["detectors"]) + "---|"]
        for p in ("test", "test_unseen", "faults"):
            if p in c:
                L.append(f"| {p} recall | {c[p]['attack_sessions']} | " + " | ".join(_f(c[p]['recall'][d]) for d in c["detectors"])
                         + f" | {c[p]['only_rules']} |")
                if c[p]["legitimate_sessions"]:
                    L.append(f"| {p} false alarms | {c[p]['legitimate_sessions']} legit. | "
                             + " | ".join(_p(c[p]['false_alarm_rate'][d], 2) for d in c["detectors"]) + " | |")
    L += ["", "## Checks", "",
          f"- Rule events the rules could not judge (unknown): {S['unknown_events']}.",
          f"- Speed: {S['timing']['ms_per_event']:.4f} ms per event (all rules and SESS-01), {S['timing']['events']:,} events.",
          f"- Total time: {S['seconds']:.0f} s."]
    (out / "REPORT.md").write_text("\n".join(L) + "\n")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--out", help="default: next free security_pipeline/artifacts/context_rules_vN")
    ap.add_argument("--xgb", help="Phase 4A binary_pre folder (default: newest xgboost_vN/binary_pre)")
    ap.add_argument("--gru", help="Phase 4B result folder (default: newest gru_vN)")
    ap.add_argument("--no-compare", action="store_true")
    a = ap.parse_args()
    t0 = time.time()
    out = Path(a.out) if a.out else versioning.next_dir("context_rules")
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} already contains results; choose another --out or leave it out for the next free number")
    for sub in ("metrics", "predictions"):
        (out / sub).mkdir(parents=True, exist_ok=True)
    version = versioning.label(out)
    print(f"results -> {out}   (version {version})")

    print("[1/5] reading events and sessions")
    events = read_events(a.dataset)
    seqdata = load_sequences(a.dataset)
    frame = seqdata.frame
    print("  " + ", ".join(f"{k}: {len(v):,} events" for k, v in events.items()) + f"; {len(frame):,} sessions")

    print("[2/5] applying the rules")
    engine = default_engine()
    res, sess, timing = apply_rules(engine, events)
    s = with_session_labels(sess, frame)
    print(f"  {len(res):,} rule results; " + ", ".join(f"{k} {v}" for k, v in res['result'].value_counts().items()))

    print("[3/5] evaluating")
    catalog = engine.catalog() + [{"rule_id": SESS01.rule_id, "title": SESS01.title, "expected": SESS01.expected,
                                   "source": SESS01.source, "permitted": [], "forbidden": [], "attempts": [], "notes": SESS01.notes}]
    signed = s[~s["anonymous"]]
    S = {"version": version, "dataset": seqdata.name, "provider": engine.provider.name,
         "catalog": catalog, "outcomes": outcome_table(res), "breach_requests": breach_requests(res, events),
         "sessions": session_metrics(s), "per_family": per_family(s), "timing": timing,
         "unknown_events": int((res["result"] == "unknown").sum()),
         "sess01": {"attack_signed_in": int((signed["label_binary"] == 1).sum()),
                    "attack_flagged": int((signed["sess01"] & (signed["label_binary"] == 1)).sum()),
                    "legit_signed_in": int((signed["label_binary"] == 0).sum()),
                    "legit_flagged": int((signed["sess01"] & (signed["label_binary"] == 0)).sum()),
                    "alternating": int(s["alternating"].sum()),
                    "cs1_sessions": int(((s["family"] == "CS-1") & (s["label_binary"] == 1)).sum()),
                    "cs1_flagged": int(((s["family"] == "CS-1") & (s["label_binary"] == 1) & s["sess01"]).sum())}}
    b = S["breach_requests"]
    print(f"  breach requests detected: {b['detected']} of {b['breach_requests']}; violations without a real breach: "
          f"{b['violations_without_a_real_breach']}; unknown: {S['unknown_events']}")

    joined = s
    if not a.no_compare:
        xdir = Path(a.xgb) if a.xgb else (versioning.latest_dir("xgboost") / "binary_pre" if versioning.latest_dir("xgboost") else None)
        gdir = Path(a.gru) if a.gru else versioning.latest_dir("gru")
        xgb = gru = None
        if xdir is not None and (xdir / "model.json").exists():
            from ..models.gru.evaluate import xgb_session_alerts
            xgb, _, _ = xgb_session_alerts(xdir, a.dataset)
        if gdir is not None and (gdir / "predictions" / "gru.csv").exists():
            gru = pd.read_csv(gdir / "predictions" / "gru.csv", usecols=["part", "session_key", "alert_index"], low_memory=False)
        print(f"[4/5] comparison with XGBoost ({xdir if xgb is not None else 'not found'}) and GRU "
              f"({gdir if gru is not None else 'not found'})")
        if xgb is not None or gru is not None:
            cmp, joined = compare(s, xgb, gru)
            cmp |= {"xgb_version": versioning.label(xdir.parent) if xgb is not None else None,
                    "gru_version": versioning.label(gdir) if gru is not None else None}
            S["comparison"] = cmp
            for p in ("test", "test_unseen", "faults"):
                if p in cmp:
                    print(f"  {p}: " + "  ".join(f"{d} {_f(cmp[p]['recall'][d])}" for d in cmp["detectors"]))
    else:
        print("[4/5] comparison skipped")

    print("[5/5] report, figures, tables")
    S["seconds"] = round(time.time() - t0, 1)
    res.to_csv(out / "predictions" / "rule_results.csv", index=False)
    joined.to_csv(out / "predictions" / "sessions.csv", index=False)
    (out / "catalog.json").write_text(json.dumps(catalog, indent=1))
    for k in ("outcomes", "breach_requests", "sessions", "per_family", "sess01", "comparison"):
        if k in S:
            (out / "metrics" / f"{k}.json").write_text(json.dumps(S[k], indent=1, default=float))
    (out / "summary.json").write_text(json.dumps(S, indent=1, default=float))
    write_report(out, S)
    from .plots import make_all
    n = len(make_all(out))
    print(f"done in {S['seconds']:.0f} s: {out / 'REPORT.md'}, {n} figure/table files")


if __name__ == "__main__":
    main()
