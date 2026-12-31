"""
Phase 4B models.

    SeqModel(cell="gru")   main model: Event IDs -> embeddings -> GRU -> next-event prediction (the plan's
                           architecture), plus small embeddings for outcome, status class and time gap
    SeqModel(cell="lstm")  same size with an LSTM cell (plan step 9, experiment E5)
    ensemble               several SeqModels trained from different random starts; their next-event
                           probabilities are averaged, which removes most of the run-to-run variation
    TransitionModel        no neural network: counts which event type follows which in normal training sessions
                           (plan step 9, "a simpler transition model")

All three answer the same question for every event of a session: how surprised was the model by it?
surprise = -ln P(observed event | everything before it), in nats. 0 = fully expected; ln(58) ~ 4.1 = as surprised
as a random guess among 58 event types; larger = less likely than chance.
"""
from __future__ import annotations

import math

import numpy as np
import torch
from torch import nn

from .sequence_dataset import collate
from .vocabulary import N_GAP, N_STATUS, Vocab, encode

DEFAULT_CFG = {"emb_token": 32, "emb_outcome": 4, "emb_status": 3, "emb_gap": 4, "hidden": 64, "layers": 1,
               "dropout": 0.2}


class SeqModel(nn.Module):
    def __init__(self, vocab: Vocab, cell: str = "gru", cfg: dict | None = None):
        super().__init__()
        c = {**DEFAULT_CFG, **(cfg or {})}
        self.cfg, self.cell_type = c, cell
        self.n_out = vocab.n_tokens
        self.e_tok = nn.Embedding(vocab.n_inputs, c["emb_token"])
        self.e_out = nn.Embedding(vocab.n_outcomes, c["emb_outcome"])
        self.e_st = nn.Embedding(N_STATUS, c["emb_status"])
        self.e_gap = nn.Embedding(N_GAP, c["emb_gap"])
        d_in = c["emb_token"] + c["emb_outcome"] + c["emb_status"] + c["emb_gap"]
        rnn = {"gru": nn.GRU, "lstm": nn.LSTM}[cell]
        self.rnn = rnn(d_in, c["hidden"], num_layers=c["layers"], batch_first=True,
                       dropout=c["dropout"] if c["layers"] > 1 else 0.0)
        self.drop = nn.Dropout(c["dropout"])
        self.head = nn.Linear(c["hidden"], self.n_out)

    def forward(self, b: dict, state=None):
        x = torch.cat([self.e_tok(b["tok"]), self.e_out(b["out"]), self.e_st(b["st"]), self.e_gap(b["gap"])], -1)
        h, state = self.rnn(self.drop(x), state)
        return self.head(self.drop(h)), state                 # logits (batch, time, n_tokens)

    def n_parameters(self) -> int:
        return sum(p.numel() for p in self.parameters())


def _to_torch(b: dict) -> dict:
    return {k: torch.from_numpy(v) for k, v in b.items()}


COMBINE = ("prob", "logmean")


def ensemble_logp(nets: list, b: dict, states=None, combine: str = "prob"):
    """
    Log-probabilities of the next event, combined over the ensemble members. With one member both are just that
    member's log-softmax.
        prob     average in PROBABILITY space, log( mean_k P_k ): an event is surprising only if every member finds
                 it surprising (gru_v1 to gru_v4)
        logmean  average of the log-probabilities, mean_k log P_k: the surprise is the members' mean surprise, so one
                 member that is clearly surprised raises it (gru_v5 experiment)
    """
    if combine not in COMBINE:
        raise ValueError(f"unknown ensemble combination {combine!r}")
    outs, new_states = [], []
    for k, n in enumerate(nets):
        logits, st = n(b, None if states is None else states[k])
        outs.append(torch.log_softmax(logits, -1))
        new_states.append(st)
    stack = torch.stack(outs)
    lp = stack.mean(0) if combine == "logmean" else torch.logsumexp(stack, 0) - math.log(len(nets))
    return lp, new_states


@torch.no_grad()
def seq_surprise(model, seqs: list[dict], vocab: Vocab, batch: int = 256, combine: str = "prob") -> list[np.ndarray]:
    """Per-event surprise for each session (no noise, dropout off). `model`: one SeqModel or a list (ensemble)."""
    nets = list(model) if isinstance(model, (list, tuple)) else [model]
    for n in nets:
        n.eval()
    order = np.argsort([len(s["tokens"]) for s in seqs])
    out: list = [None] * len(seqs)
    for a in range(0, len(seqs), batch):
        ids = order[a:a + batch]
        b = _to_torch(collate([encode(seqs[i], vocab) for i in ids]))
        logp, _ = ensemble_logp(nets, b, combine=combine)
        lp = logp.gather(-1, b["target"].unsqueeze(-1)).squeeze(-1)
        lp = (-lp).numpy()
        for j, i in enumerate(ids):
            out[i] = lp[j, :len(seqs[i]["tokens"])].astype(np.float64)
    return out


class TransitionModel:
    """
    P(next event type | previous event type), counted on normal training sessions, with add-alpha smoothing so
    an unseen transition gets a small probability instead of zero. The previous type of the first event is BOS.
    """

    def __init__(self, vocab: Vocab, alpha: float = 0.1):
        self.vocab, self.alpha = vocab, alpha
        self.counts = np.zeros((vocab.n_inputs, vocab.n_tokens), dtype=np.float64)

    def fit(self, seqs: list[dict]) -> "TransitionModel":
        for s in seqs:
            prev = self.vocab.bos
            for t in s["tokens"]:
                self.counts[prev, t] += 1
                prev = t
        return self

    def _logp(self) -> np.ndarray:
        c = self.counts[:, 2:] + self.alpha                  # never predict pad (0) or unknown (1)
        lp = np.full(self.counts.shape, -math.log(1e-9))
        lp[:, 2:] = np.log(c / c.sum(1, keepdims=True))
        lp[:, :2] = math.log(1e-9)
        return lp

    def surprise(self, seqs: list[dict]) -> list[np.ndarray]:
        lp = self._logp()
        out = []
        for s in seqs:
            t = np.asarray(s["tokens"])
            prev = np.r_[self.vocab.bos, t[:-1]]
            out.append(-lp[prev, t])
        return out

    def nll(self, seqs: list[dict]) -> float:
        s = np.concatenate(self.surprise(seqs))
        return float(s.mean())

    def to_json(self) -> dict:
        nz = np.argwhere(self.counts > 0)
        return {"alpha": self.alpha, "shape": list(self.counts.shape),
                "counts": [[int(i), int(j), float(self.counts[i, j])] for i, j in nz]}

    @classmethod
    def from_json(cls, vocab: Vocab, d: dict) -> "TransitionModel":
        m = cls(vocab, d["alpha"])
        if list(m.counts.shape) != d["shape"]:
            raise ValueError("transition model does not match the vocabulary")
        for i, j, c in d["counts"]:
            m.counts[i, j] = c
        return m
