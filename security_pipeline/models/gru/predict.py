"""
Phase 4B: use a saved sequence model.

    from security_pipeline.models.gru.predict import GRUDetector
    det = GRUDetector("security_pipeline/artifacts/gru/gru")

    det.score_session(events)          # a whole session at once
    s = det.open_session()             # or live, one event at a time
    s.update(event)                    # -> surprise of this event, running score, alert

An event is a dict with `event_type`, `outcome`, `status_code` and its time: `ts` (seconds) or `timestamp`
(ISO 8601, as in the security event log). Unknown event types are mapped to the vocabulary's "unknown" id and
counted in the result. Both ways of scoring give the same numbers (checked by the tests).

    python -m security_pipeline.models.gru.predict --model DIR --events events_labeled.jsonl --show 3
"""
from __future__ import annotations

import argparse
import json
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch

from .model import ensemble_logp
from .scoring import running
from .sequence_dataset import collate
from .train import load_model
from .vocabulary import N_STATUS, encode, gap_bucket

OUTCOMES = ["none", "success", "failure", "denied", "rejected", "blocked", "error"]


def _ts(e: dict) -> float:
    if "ts" in e and e["ts"] is not None:
        return float(e["ts"])
    return datetime.fromisoformat(str(e["timestamp"]).replace("Z", "+00:00")).timestamp()


class GRUDetector:
    def __init__(self, model_dir: str | Path):
        self.scorer, self.cfg, thr, self.meta = load_model(model_dir)
        self.vocab = self.scorer.vocab
        self.threshold = float(thr["alert_threshold"])
        self.method = thr["method"]

    def to_sequence(self, events: list[dict]) -> tuple[dict, int]:
        evs = sorted(events, key=_ts)
        tok, out, st, dts, unknown, prev = [], [], [], [], 0, None
        for e in evs:
            t = self.vocab.tokens.get(e.get("event_type"), 1)
            unknown += t == 1
            tok.append(t)
            out.append(OUTCOMES.index(e["outcome"]) if e.get("outcome") in OUTCOMES else 0)
            st.append(min((e.get("status_code") or 0) // 100, N_STATUS - 1))
            ts = _ts(e)
            dts.append(round(ts - prev, 3) if prev is not None else 0.0)
            prev = ts
        return {"tokens": tok, "outcomes": out, "status": st, "dts": dts}, unknown

    def score_session(self, events: list[dict]) -> dict:
        if not events:
            raise ValueError("empty session")
        seq, unknown = self.to_sequence(events)
        s = self.scorer.surprise([seq])[0]
        r = running(s, self.method)
        hit = np.flatnonzero(r >= self.threshold)
        return {"surprise": [round(float(x), 4) for x in s], "running_score": [round(float(x), 4) for x in r],
                "session_score": float(r.max()), "alert": bool(len(hit)), "alert_index": int(hit[0]) if len(hit) else -1,
                "unknown_event_types": int(unknown), "method": self.method, "threshold": self.threshold,
                "model_version": self.meta["model_version"],
                "prediction_timestamp": datetime.now(timezone.utc).isoformat(timespec="milliseconds")}

    def open_session(self) -> "SessionStream":
        return SessionStream(self)


class SessionStream:
    """Live scoring: keeps each member's memory between events, so each event costs one step per member."""

    def __init__(self, det: GRUDetector):
        self.det, self.state, self.prev, self.prev_ts = det, None, None, None
        self.surprises: list[float] = []
        self.alert_index = -1

    @torch.no_grad()
    def update(self, event: dict) -> dict:
        d = self.det
        seq, _ = d.to_sequence([event])
        ts = _ts(event)
        if d.scorer.kind == "transition":
            prev_tok = d.vocab.bos if self.prev is None else self.prev["tokens"][0]
            s = float(d.scorer.trans.surprise([{"tokens": [prev_tok, seq["tokens"][0]]}])[0][1]) if self.prev is not None \
                else float(d.scorer.trans.surprise([seq])[0][0])
        else:
            # one step: the previous event's features + the gap to this event, predicting this event's type
            if self.prev is None:
                step = encode({**seq, "dts": [0.0]}, d.vocab)
            else:
                pair = {k: self.prev[k] + seq[k] for k in ("tokens", "outcomes", "status")}
                pair["dts"] = [0.0, round(ts - self.prev_ts, 3)]
                full = encode(pair, d.vocab)
                step = {k: v[1:] for k, v in full.items()}
            b = {k: torch.from_numpy(v) for k, v in collate([step]).items()}
            logp, self.state = ensemble_logp(d.scorer.nets, b, self.state, d.scorer.combine)   # all members
            s = float(-logp[0, -1, b["target"][0, -1]])
        self.prev, self.prev_ts = seq, ts
        self.surprises.append(s)
        r = float(running(np.array(self.surprises), d.method)[-1])
        if r >= d.threshold and self.alert_index < 0:
            self.alert_index = len(self.surprises) - 1
        return {"surprise": s, "running_score": r, "alert": r >= d.threshold, "event_index": len(self.surprises) - 1,
                "first_alert_index": self.alert_index}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True)
    ap.add_argument("--events", required=True, help="a JSONL file of security events (e.g. events_labeled.jsonl)")
    ap.add_argument("--show", type=int, default=3)
    a = ap.parse_args()
    det = GRUDetector(a.model)
    by = defaultdict(list)
    with open(a.events) as f:
        for line in f:
            e = json.loads(line)
            by[e["session_key"]].append(e)
    res = {k: det.score_session(v) for k, v in by.items()}
    print(f"{len(res)} sessions scored, {sum(r['alert'] for r in res.values())} alerts "
          f"(threshold {det.threshold:.4f}, method {det.method})")
    for k, r in list(res.items())[: a.show]:
        print(k, json.dumps({x: r[x] for x in ("session_score", "alert", "alert_index", "unknown_event_types")}))


if __name__ == "__main__":
    main()
