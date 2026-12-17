"""
Phase 4B vocabulary and input encoding.

The event vocabulary is the dataset's vocab.json, written by Phase 3 from the backend's CLOSED registry of event
types. It is not learned from the data, so it cannot leak anything from the test split.

One session of n events becomes n prediction steps. At step i the model sees:

    token    the previous event's type (step 0: a BOS "start of session" token)
    outcome  the previous event's outcome (none / success / failure / denied / ...)
    status   the previous event's HTTP status class (none / 2xx / 3xx / 4xx / 5xx)
    gap      the time between the previous event and the event being predicted, in coarse buckets

and predicts the type of event i. Everything it sees is known when event i arrives, so the same scoring works live.

The time gap is put in ~doubling buckets rather than given exactly, and during training it is multiplied by random
noise before bucketing, so the model cannot memorise the exact timings of the traffic generator.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

# upper edges of the time-gap buckets, in seconds. Bucket 0 = first event of the session (no previous event).
GAP_EDGES = (0.01, 0.05, 0.2, 0.5, 1.0, 2.0, 5.0, 10.0, 30.0, 60.0, 120.0, 300.0)
N_GAP = len(GAP_EDGES) + 2          # first-event bucket + one per edge + "longer than the last edge"
N_STATUS = 6                         # 0 none, 1..5 = 1xx..5xx
GAP_NOISE_SIGMA = 0.25               # training only: gap * exp(N(0, sigma)), about +-25%


@dataclass(frozen=True)
class Vocab:
    tokens: dict                     # event type -> id (0 = pad, 1 = unknown)
    outcomes: list
    classes: list

    @property
    def n_tokens(self) -> int:       # ids 0 .. n_tokens-1, BOS excluded
        return max(self.tokens.values()) + 1

    @property
    def bos(self) -> int:
        return self.n_tokens

    @property
    def n_inputs(self) -> int:       # token ids the model can SEE (with BOS)
        return self.n_tokens + 1

    @property
    def n_outcomes(self) -> int:
        return len(self.outcomes) + 1    # +1: "no previous event"

    def to_json(self) -> dict:
        return {"pad": 0, "unk": 1, "tokens": self.tokens, "outcomes": self.outcomes, "classes": self.classes}


def load_vocab(path: str | Path) -> Vocab:
    v = json.loads(Path(path).read_text())
    if v.get("pad") != 0 or v.get("unk") != 1:
        raise ValueError(f"{path}: expected pad=0 and unk=1")
    return Vocab(tokens=dict(v["tokens"]), outcomes=list(v["outcomes"]), classes=list(v["classes"]))


def gap_bucket(gaps: np.ndarray) -> np.ndarray:
    """Seconds -> bucket 1..N_GAP-1 (bucket 0 is reserved for the first event)."""
    return 1 + np.searchsorted(np.asarray(GAP_EDGES), np.asarray(gaps, dtype=float), side="left")


def encode(seq: dict, vocab: Vocab, rng: np.random.Generator | None = None) -> dict:
    """
    One session (a row of gru_sequences.jsonl) -> model inputs and targets, all of length n.
    rng given = training: time gaps get random noise.
    """
    tok = np.asarray(seq["tokens"], dtype=np.int64)
    n = len(tok)
    out = np.asarray(seq["outcomes"], dtype=np.int64)
    st = np.clip(np.asarray(seq["status"], dtype=np.int64), 0, N_STATUS - 1)
    gaps = np.asarray(seq["dts"], dtype=float)
    if rng is not None:
        gaps = gaps * np.exp(rng.normal(0.0, GAP_NOISE_SIGMA, size=n))
    gap_in = gap_bucket(gaps)
    gap_in[0] = 0
    return {
        "tok": np.r_[vocab.bos, tok[:-1]],
        "out": np.r_[0, out[:-1] + 1],          # 0 = no previous event; outcome ids shifted by one
        "st": np.r_[0, st[:-1]],
        "gap": gap_in,
        "target": tok,
    }
