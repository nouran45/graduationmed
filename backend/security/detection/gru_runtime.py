"""
Runs the saved GRU ensemble (Phase 4B) with numpy only, one event at a time.

Same reason as xgb_runtime.py: the backend's pinned torch is older than the one the model was trained with, and the
live scorer needs only the forward pass. The weights file is read with the safetensors format rules (8-byte header
length, JSON header, raw little-endian tensors); no code is executed while loading.

The maths follow torch.nn.GRU (gate order r, z, n) and security_pipeline/models/gru/predict.py SessionStream:
at each event the model sees the PREVIOUS event (type, outcome, status class) and the time gap, and the surprise of
the event is -ln of the ensemble's averaged probability for its type. tests/test_security_detection.py checks the
surprises against values computed by the torch implementation.
"""
from __future__ import annotations

import json
import struct
from pathlib import Path

import numpy as np

OUTCOMES = ["none", "success", "failure", "denied", "rejected", "blocked", "error"]
N_STATUS = 6
_DTYPES = {"F32": np.float32, "F64": np.float64, "F16": np.float16}


def read_safetensors(path: str | Path) -> dict[str, np.ndarray]:
    raw = Path(path).read_bytes()
    (n,) = struct.unpack("<Q", raw[:8])
    header = json.loads(raw[8:8 + n])
    base = 8 + n
    out = {}
    for name, info in header.items():
        if name == "__metadata__":
            continue
        dt = _DTYPES.get(info["dtype"])
        if dt is None:
            raise ValueError(f"unsupported tensor type {info['dtype']}")
        a, b = info["data_offsets"]
        out[name] = np.frombuffer(raw[base + a: base + b], dtype=np.dtype(dt).newbyteorder("<")).reshape(info["shape"]).copy()
    return out


def _sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


class _Member:
    def __init__(self, w: dict, prefix: str):
        g = lambda k: w[prefix + k].astype(np.float64)        # noqa: E731
        self.e_tok, self.e_out, self.e_st, self.e_gap = g("e_tok.weight"), g("e_out.weight"), g("e_st.weight"), g("e_gap.weight")
        self.w_ih, self.w_hh = g("rnn.weight_ih_l0"), g("rnn.weight_hh_l0")
        self.b_ih, self.b_hh = g("rnn.bias_ih_l0"), g("rnn.bias_hh_l0")
        self.head_w, self.head_b = g("head.weight"), g("head.bias")
        self.hidden = self.w_hh.shape[1]

    def step(self, tok: int, out: int, st: int, gap: int, h: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        x = np.concatenate([self.e_tok[tok], self.e_out[out], self.e_st[st], self.e_gap[gap]])
        gi, gh = self.w_ih @ x + self.b_ih, self.w_hh @ h + self.b_hh
        H = self.hidden
        r = _sigmoid(gi[:H] + gh[:H])
        z = _sigmoid(gi[H:2 * H] + gh[H:2 * H])
        n = np.tanh(gi[2 * H:] + r * gh[2 * H:])
        h = (1 - z) * n + z * h
        logits = self.head_w @ h + self.head_b
        m = logits.max()
        return logits - (m + np.log(np.exp(logits - m).sum())), h       # log-softmax, new state


class GRUModel:
    def __init__(self, model_dir: str | Path):
        d = Path(model_dir)
        self.cfg = json.loads((d / "config.json").read_text())
        self.vocab = json.loads((d / "vocab.json").read_text())
        thr = json.loads((d / "threshold.json").read_text())
        self.meta = json.loads((d / "metadata.json").read_text())
        if self.cfg.get("model_type") != "gru" or self.cfg.get("architecture", {}).get("layers", 1) != 1:
            raise ValueError("only single-layer GRU models are supported")
        self.tokens = dict(self.vocab["tokens"])
        self.n_tokens = max(self.tokens.values()) + 1
        self.bos = self.n_tokens
        self.gap_edges = np.asarray(self.cfg["gap_edges_seconds"], dtype=float)
        self.method = thr["method"]
        self.threshold = float(thr["alert_threshold"])
        self.combine = self.cfg.get("combine", "prob")            # how the members' predictions are combined
        if self.combine not in ("prob", "logmean"):
            raise ValueError(f"unknown ensemble combination {self.combine!r}")
        w = read_safetensors(d / "weights.safetensors")
        n = int(self.cfg.get("members", 1))
        self.members = [_Member(w, f"m{k}." if any(x.startswith("m0.") for x in w) else "") for k in range(n)]

    def token(self, event_type) -> int:
        return self.tokens.get(event_type, 1)                     # 1 = unknown

    def gap_bucket(self, gap: float) -> int:
        return int(1 + np.searchsorted(self.gap_edges, float(gap), side="left"))

    def new_stream(self) -> "GRUStream":
        return GRUStream(self)


class GRUStream:
    """Live scoring of one session. update() with each event in time order; ~0.1 ms per event."""

    __slots__ = ("model", "h", "prev", "prev_ts", "recent", "n", "max_score", "first_alert_index", "unknown")

    def __init__(self, model: GRUModel):
        self.model = model
        self.h = [np.zeros(m.hidden) for m in model.members]
        self.prev = None                                          # (token, outcome id, status class)
        self.prev_ts = None
        self.recent: list[float] = []                             # surprises inside the aggregation window
        self.n = 0
        self.max_score = 0.0
        self.first_alert_index = -1
        self.unknown = 0

    def _window(self) -> int:
        m = self.model.method
        if m == "max1":
            return 1
        if m.startswith("win"):
            return int(m[3:])
        raise ValueError(f"aggregation {m!r} is not supported live")

    def update(self, event_type, outcome, status_code, ts: float) -> dict:
        md = self.model
        tok = md.token(event_type)
        self.unknown += tok == 1
        out = OUTCOMES.index(outcome) if outcome in OUTCOMES else 0
        st = min(int(status_code or 0) // 100, N_STATUS - 1)
        if self.prev is None:
            inp = (md.bos, 0, 0, 0)
        else:
            gap = round(ts - self.prev_ts, 3)
            inp = (self.prev[0], self.prev[1] + 1, self.prev[2], md.gap_bucket(gap))
        logps = []
        for k, m in enumerate(md.members):
            lp, self.h[k] = m.step(*inp, self.h[k])
            logps.append(lp[tok])
        if md.combine == "logmean":                               # mean of the members' log-probabilities
            lp = float(np.mean(logps))
        else:                                                     # average in probability space
            lp = np.logaddexp.reduce(np.asarray(logps)) - np.log(len(logps))
        s = float(-lp)
        self.prev, self.prev_ts = (tok, out, st), ts
        self.recent.append(s)
        k = self._window()
        if len(self.recent) > k:
            self.recent.pop(0)
        score = sum(self.recent) / len(self.recent)
        self.max_score = max(self.max_score, score)
        if score >= md.threshold and self.first_alert_index < 0:
            self.first_alert_index = self.n
        self.n += 1
        return {"surprise": s, "running_score": score, "over_threshold": score >= md.threshold}
