"""
Phase 4B: evaluate a SAVED sequence model on a different batch, without retraining (the GRU counterpart of
`xgboost.evaluate --cross`).

    python -m security_pipeline.models.gru.cross_eval --model security_pipeline/artifacts/gru_v3/gru \
        --dataset datasets/v1.3-batch4 [--out cross_v1.3-batch4.json]
    python -m security_pipeline.models.gru.cross_eval --model security_pipeline/artifacts/gru_v4/gru \
        --dataset datasets/v1.3 --split test        (before/after: two models on exactly the same sessions)

Every session of the dataset counts (the model never saw this batch, so there is no train/test split to respect),
plus the fault set when the dataset has one. With --split, only the runs of that split count (the fault set is
reported whole): use it to compare an old and a new model on the same held-back sessions. A session is malicious if any of its events belongs to an attack class,
and flagged if its running score reaches the model's saved threshold at some event (as in `evaluate`).

Reported:
    main     legitimate sessions: false-alarm rate; malicious sessions: recall overall and per family
    faults   recall on sessions that contain a SUCCESSFUL breach, per family
    unknown  events whose type is not in the model's vocabulary (they were never seen in training)
"""
from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path

from ... import common as C
from .predict import GRUDetector


def read_sessions(path: Path, runs: set | None = None) -> dict:
    by = defaultdict(list)
    with open(path, encoding="utf-8") as f:
        for line in f:
            e = json.loads(line)
            if runs is None or e["run_id"] in runs:
                by[e["session_key"]].append(e)
    return by


def session_label(evs: list) -> dict:
    attack = [e for e in evs if e["label_class"] in C.ATTACK_CLASSES]
    fam = Counter(e["family"] for e in (attack or evs)).most_common(1)[0][0]
    return {"malicious": bool(attack), "family": fam, "breach": any(e.get("violation_succeeded") for e in evs)}


def summarise(det: GRUDetector, sessions: dict) -> dict:
    rows, unknown, n_events = [], Counter(), 0
    for evs in sessions.values():
        r = det.score_session(evs)
        rows.append({**session_label(evs), "alert": r["alert"]})
        n_events += len(evs)
        for e in evs:
            if e.get("event_type") not in det.vocab.tokens:
                unknown[e.get("event_type")] += 1
    legit = [r for r in rows if not r["malicious"]]
    mal = [r for r in rows if r["malicious"]]
    fams = defaultdict(list)
    for r in mal:
        fams[r["family"]].append(r)
    breach = [r for r in rows if r["breach"]]
    bfams = defaultdict(list)
    for r in breach:
        bfams[r["family"]].append(r)
    rate = lambda xs: round(sum(x["alert"] for x in xs) / len(xs), 4) if xs else None
    return {
        "sessions": len(rows), "legitimate_sessions": len(legit), "malicious_sessions": len(mal),
        "false_alarm_rate": rate(legit), "recall": rate(mal),
        "per_family": [{"family": f, "class": C.FAMILY_CLASS.get(f), "held_out": f in C.HELD_OUT_FAMILIES,
                        "sessions": len(v), "recall": rate(v)} for f, v in sorted(fams.items())],
        "breach_sessions": len(breach), "recall_on_breaches": rate(breach),
        "breach_per_family": [{"family": f, "sessions": len(v), "recall": rate(v)} for f, v in sorted(bfams.items())],
        "unknown_events": sum(unknown.values()), "events": n_events,
        "unknown_event_types": dict(unknown.most_common()),
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True, help="a saved GRU model folder (e.g. security_pipeline/artifacts/gru_v3/gru)")
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--split", help="only the runs of this split (e.g. test), read from split_manifest.json")
    ap.add_argument("--out")
    a = ap.parse_args()
    det, ds = GRUDetector(a.model), Path(a.dataset)
    runs = None
    if a.split:
        runs = {r for r, s in json.loads((ds / "split_manifest.json").read_text()).items() if s == a.split}
        if not runs:
            raise SystemExit(f"no runs in split '{a.split}' of {ds}")
    rep = {"model": a.model, "model_version": det.meta["model_version"], "dataset": ds.name, "split": a.split or "all",
           "threshold": det.threshold, "method": det.method,
           "main": summarise(det, read_sessions(ds / "events_labeled.jsonl", runs))}
    if (ds / "eval_faults" / "events_labeled.jsonl").exists():
        rep["faults"] = summarise(det, read_sessions(ds / "eval_faults" / "events_labeled.jsonl"))
    text = json.dumps(rep, indent=1)
    if a.out:
        Path(a.out).write_text(text)
    m = rep["main"]
    print(f"{ds.name} ({rep['split']}): {m['sessions']} sessions, false alarms {m['false_alarm_rate']}, recall {m['recall']}, "
          f"unknown events {m['unknown_events']}/{m['events']}")
    for r in m["per_family"]:
        print(f"  {r['family']:7} {r['sessions']:5} sessions  recall {r['recall']}")
    if "faults" in rep:
        f = rep["faults"]
        print(f"faults: {f['breach_sessions']} sessions with a successful breach, recall {f['recall_on_breaches']}")
        for r in f["breach_per_family"]:
            print(f"  {r['family']:7} {r['sessions']:5} sessions  recall {r['recall']}")


if __name__ == "__main__":
    main()
