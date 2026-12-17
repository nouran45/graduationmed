"""
Phase 4B data: sessions as event sequences, with the same splits as Phase 4A.

Sources (all written by Phase 3's build_dataset):
    gru_sequences.jsonl              one session per line: tokens, outcomes, status, dts, step_labels
    sessions.jsonl                   the run(s) each session belongs to
    vocab.json                       closed event vocabulary
    eval_faults/...                  fault set (evaluation only), plus which sessions contained a SUCCESSFUL breach

Parts (by run, as in Phase 4A, so one run is never in two parts):
    train        model training: ONLY sessions labelled normal are used to fit the GRU
    val_fit      early stopping and the choice of how surprise is summed (first half of val, by run)
    val_cal      the alert threshold (second half of val, by run)
    test         known attack families
    test_unseen  held-out attack families
    faults       fault set
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd

from .vocabulary import Vocab, encode, load_vocab

MALICIOUS = ("authentication_abuse", "unauthorized_access", "api_abuse")


def _half(run_id: str) -> int:                       # identical to Phase 4A's split of val
    return int(hashlib.sha256(run_id.encode()).hexdigest(), 16) % 2


def _jsonl(p: Path) -> list[dict]:
    with p.open() as f:
        return [json.loads(line) for line in f if line.strip()]


@dataclass
class SeqData:
    name: str
    path: Path
    vocab: Vocab
    seqs: list[dict]                                 # all sessions (main + faults), aligned with `frame`
    frame: pd.DataFrame                              # one row per session
    manifest: dict = field(default_factory=dict)

    def part(self, name: str) -> pd.DataFrame:
        f = self.frame
        if name == "all":
            return f[f["part"] != "faults"]
        if name == "val":
            return f[f["part"].isin(["val_fit", "val_cal"])]
        if name == "train_normal":
            return f[(f["part"] == "train") & (f["label_class"] == "normal")]
        return f[f["part"] == name]

    def sequences(self, rows: pd.DataFrame) -> list[dict]:
        return [self.seqs[i] for i in rows["idx"]]


def _breach_sessions(events_path: Path) -> set[str]:
    out = set()
    if not events_path.exists():
        return out
    with events_path.open() as f:
        for line in f:
            e = json.loads(line)
            if e.get("violation_succeeded"):
                out.add(e["session_key"])
    return out


def _frame(seqs: list[dict], sessions: dict, faults: bool, breach: set[str], offset: int) -> pd.DataFrame:
    rows = []
    for i, s in enumerate(seqs):
        meta = sessions.get(s["session_key"], {})
        runs = meta.get("run_ids") or ["?"]
        run = sorted(runs)[0]
        split = s["split"]
        if faults:
            part = "faults"
        elif split == "val":
            part = "val_fit" if _half(run) == 0 else "val_cal"
        else:
            part = split
        rows.append({"idx": offset + i, "session_key": s["session_key"], "run_id": run, "split": split,
                     "part": part, "family": s["family"], "label_class": s["label_class"],
                     "label_binary": int(s["label_class"] in MALICIOUS), "length": int(s["length"]),
                     "anonymous": bool(meta.get("anonymous", s["session_key"].startswith("anon:"))),
                     "breach": bool(s["session_key"] in breach)})
    return pd.DataFrame(rows)


def load_sequences(path: str | Path) -> SeqData:
    path = Path(path)
    need = ["gru_sequences.jsonl", "sessions.jsonl", "vocab.json", "manifest.json"]
    missing = [n for n in need if not (path / n).exists()]
    if missing:
        raise SystemExit(f"{path} lacks {missing}: is it a dataset built by Phase 3's build_dataset?")
    manifest = json.loads((path / "manifest.json").read_text())
    vocab = load_vocab(path / "vocab.json")
    seqs = _jsonl(path / "gru_sequences.jsonl")
    sessions = {s["session_key"]: s for s in _jsonl(path / "sessions.jsonl")}
    frame = _frame(seqs, sessions, False, set(), 0)
    fdir = path / "eval_faults"
    if (fdir / "gru_sequences.jsonl").exists():
        fv = load_vocab(fdir / "vocab.json") if (fdir / "vocab.json").exists() else vocab
        if fv.tokens != vocab.tokens:
            raise SystemExit("eval_faults/vocab.json differs from the dataset's vocab.json")
        fseqs = _jsonl(fdir / "gru_sequences.jsonl")
        fsess = {s["session_key"]: s for s in _jsonl(fdir / "sessions.jsonl")} if (fdir / "sessions.jsonl").exists() else {}
        ff = _frame(fseqs, fsess, True, _breach_sessions(fdir / "events_labeled.jsonl"), len(seqs))
        seqs = seqs + fseqs
        frame = pd.concat([frame, ff], ignore_index=True)
    if frame["length"].min() < 1:
        raise SystemExit("empty session in gru_sequences.jsonl")
    return SeqData(manifest.get("version", path.name), path, vocab, seqs, frame, manifest)


# ---------------------------------------------------------------- duplicate check
def duplicate_report(data: SeqData, classes: tuple = ("normal",)) -> dict:
    """
    How many evaluation sessions have exactly the same event-type sequence as some TRAINING session the model
    learns from (`classes`). Such sessions are easy for the model (it has seen them), so results are also reported
    without them.
    """
    t = data.part("train")
    seen = {tuple(s["tokens"]) for s in data.sequences(t[t["label_class"].isin(classes)])}
    rep = {}
    for p in ("val_fit", "val_cal", "test", "test_unseen", "faults"):
        rows = data.part(p)
        if not len(rows):
            continue
        dup = np.array([tuple(s["tokens"]) in seen for s in data.sequences(rows)])
        neg = (rows["label_binary"] == 0).to_numpy()
        rep[p] = {"sessions": int(len(rows)), "identical_to_a_training_session": int(dup.sum()),
                  "share": round(float(dup.mean()), 4),
                  "share_non_malicious": round(float(dup[neg].mean()), 4) if neg.any() else None,
                  "share_malicious": round(float(dup[~neg].mean()), 4) if (~neg).any() else None}
    data.frame["duplicate_of_train"] = [tuple(s["tokens"]) in seen for s in data.seqs]
    return rep


# ---------------------------------------------------------------- training batches
def training_windows(seqs: list[dict], vocab: Vocab, rng: np.random.Generator, max_len: int = 128,
                     slice_prob: float = 0.3, warmup: int = 4) -> list[dict]:
    """
    Encoded training examples for one epoch. Long sessions are cut to a random window of max_len steps; other
    sessions, with probability slice_prob, also yield a random window of their middle, so the model does not just
    memorise how sessions begin. A window that does not start at the beginning has no BOS, so the loss of its first
    `warmup` steps (while the GRU's memory fills) is ignored.
    """
    out = []
    for s in seqs:
        e = encode(s, vocab, rng)
        n = len(e["target"])
        mask = np.ones(n, dtype=np.float32)
        windows = []
        if n > max_len:
            st = int(rng.integers(0, n - max_len + 1))
            windows.append((st, st + max_len))
        else:
            windows.append((0, n))
            if n >= 16 and rng.random() < slice_prob:
                L = int(rng.integers(8, n))
                st = int(rng.integers(1, n - L + 1))
                windows.append((st, st + L))
        for a, b in windows:
            m = mask[a:b].copy()
            if a > 0:
                m[:warmup] = 0.0
            out.append({k: v[a:b] for k, v in e.items()} | {"mask": m})
    return out


def collate(items: list[dict]) -> dict:
    """Pad to the longest item. Returns numpy arrays (batch, time); `mask` is 0 on padding."""
    L = max(len(it["target"]) for it in items)
    B = len(items)
    out = {k: np.zeros((B, L), dtype=np.int64) for k in ("tok", "out", "st", "gap", "target")}
    out["mask"] = np.zeros((B, L), dtype=np.float32)
    for i, it in enumerate(items):
        n = len(it["target"])
        for k in ("tok", "out", "st", "gap", "target"):
            out[k][i, :n] = it[k]
        out["mask"][i, :n] = it.get("mask", np.ones(n, dtype=np.float32))
    return out
