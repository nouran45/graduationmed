"""
Phase 4B training, threshold and saving.

    python -m security_pipeline.models.gru.train --dataset datasets/v1.1 --cell gru --out DIR

What the model learns from (`--train-on`):
    legitimate   (default) normal AND benign-anomaly sessions of the train split: everything that is not an attack.
                 The plan says "train a GRU to predict the next normal event"; "normal" there means "not an attack".
                 A model that never sees typos, stale links or refused pages finds them as surprising as attacks,
                 which pushes the alert threshold above most attacks (measured in run gru_v1).
    normal       normal sessions only (the literal reading; kept as a comparison model)

Members (`--members`, default 3): the network is trained several times from different random starts and the
members' next-event probabilities are averaged (an ensemble). Single trainings differed a lot in gru_v1 (test
recall 0.61 to 0.94); the ensemble removes most of that luck.

Early stopping watches the next-event loss on the NORMAL sessions of val_fit. The aggregation method is chosen on
val_fit (PR-AUC) and the alert threshold on val_cal (false-alarm rule), as in Phase 4A.

Saved, with no pickle anywhere (same policy as Phase 4A):
    weights.safetensors   network weights of all members (data only)   or  transition.json (transition model)
    config.json           architecture, members, input encoding, aggregation method
    vocab.json            the event vocabulary the model was trained with
    threshold.json        alert threshold and the rule that chose it
    metadata.json         version, dataset fingerprint, training history, sizes
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import torch
from safetensors.torch import load_file, save_file
from torch import nn

from .model import SeqModel, TransitionModel, _to_torch, seq_surprise
from .scoring import choose_method, choose_threshold, session_scores
from .sequence_dataset import SeqData, collate, load_sequences, training_windows
from .vocabulary import GAP_EDGES, GAP_NOISE_SIGMA, Vocab, load_vocab

MODEL_FAMILY = "mediguard-gru"
TRAIN_DEFAULTS = {"lr": 3e-3, "batch": 64, "max_epochs": 80, "patience": 6, "weight_decay": 1e-5, "max_len": 128,
                  "slice_prob": 0.3, "clip": 1.0}
TRAIN_ON = {"legitimate": ("normal", "benign_operational_anomaly"), "normal": ("normal",)}


# ---------------------------------------------------------------- a common interface for all models
class Scorer:
    def __init__(self, kind: str, vocab: Vocab, nets: list | None = None, trans: TransitionModel | None = None,
                 combine: str = "prob"):
        self.kind, self.vocab, self.nets, self.trans, self.combine = kind, vocab, list(nets or []), trans, combine

    def surprise(self, seqs: list[dict]) -> list[np.ndarray]:
        if self.kind == "transition":
            return self.trans.surprise(seqs)
        return seq_surprise(self.nets, seqs, self.vocab, combine=self.combine)

    def member(self, k: int) -> "Scorer":
        return Scorer(self.kind, self.vocab, nets=[self.nets[k]])

    def combined(self, combine: str) -> "Scorer":
        """The same members, combined another way (no retraining)."""
        return Scorer(self.kind, self.vocab, nets=self.nets, combine=combine)


def _seed(seed: int) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)


def _nll(net: SeqModel, seqs: list[dict], vocab: Vocab) -> float:
    return float(np.concatenate(seq_surprise(net, seqs, vocab)).mean())


def train_rows(data: SeqData, classes: tuple = ("normal",)):
    t = data.part("train")
    return t[t["label_class"].isin(classes)]


def fit_seq(data: SeqData, cell: str, cfg: dict | None = None, train_cfg: dict | None = None, seed: int = 42,
            log=print, classes: tuple = ("normal",)) -> tuple[SeqModel, dict]:
    """Train ONE GRU or LSTM on training sessions of `classes`; early stopping on val_fit normal sessions."""
    tc = {**TRAIN_DEFAULTS, **(train_cfg or {})}
    _seed(seed)
    rng = np.random.default_rng(seed)
    vocab = data.vocab
    train = data.sequences(train_rows(data, classes))
    vf = data.part("val_fit")
    val = data.sequences(vf[vf["label_class"] == "normal"])
    if not train or not val:
        raise SystemExit("no training sessions or no normal val_fit sessions")
    net = SeqModel(vocab, cell, cfg)
    opt = torch.optim.AdamW(net.parameters(), lr=tc["lr"], weight_decay=tc["weight_decay"])
    lossf = nn.CrossEntropyLoss(reduction="none")
    best, best_state, bad, hist = float("inf"), None, 0, []
    for ep in range(1, tc["max_epochs"] + 1):
        t0 = time.time()
        net.train()
        items = training_windows(train, vocab, rng, tc["max_len"], tc["slice_prob"])
        order = rng.permutation(len(items))
        tot, cnt = 0.0, 0.0
        for a in range(0, len(items), tc["batch"]):
            b = _to_torch(collate([items[i] for i in order[a:a + tc["batch"]]]))
            logits, _ = net(b)
            l = lossf(logits.reshape(-1, logits.shape[-1]), b["target"].reshape(-1)) * b["mask"].reshape(-1)
            loss = l.sum() / b["mask"].sum().clamp(min=1)
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(net.parameters(), tc["clip"])
            opt.step()
            tot += float(l.detach().sum()); cnt += float(b["mask"].sum())
        vl = _nll(net, val, vocab)
        hist.append({"epoch": ep, "train_loss": tot / max(cnt, 1), "val_fit_normal_loss": vl,
                     "seconds": round(time.time() - t0, 2)})
        log(f"    epoch {ep:2d}  train {tot / max(cnt, 1):.4f}  val_fit normal {vl:.4f}  ({hist[-1]['seconds']} s)")
        if vl < best - 1e-4:
            best, best_state, bad = vl, copy.deepcopy(net.state_dict()), 0
        else:
            bad += 1
            if bad >= tc["patience"]:
                break
    net.load_state_dict(best_state)
    net.eval()
    best_ep = min(hist, key=lambda h: h["val_fit_normal_loss"])["epoch"]
    return net, {"seed": seed, "history": hist, "best_epoch": best_ep, "best_val_fit_normal_loss": best,
                 "train_cfg": tc, "train_sessions": len(train), "val_fit_normal_sessions": len(val),
                 "train_classes": list(classes)}


def fit_ensemble(data: SeqData, cell: str, seeds: list[int], classes: tuple, cfg: dict | None = None,
                 train_cfg: dict | None = None, log=print) -> tuple[list[SeqModel], dict]:
    nets, infos = [], []
    for sd in seeds:
        log(f"   member seed {sd}")
        net, info = fit_seq(data, cell, cfg, train_cfg, sd, lambda *_: None, classes)
        log(f"    best epoch {info['best_epoch']}, val_fit normal loss {info['best_val_fit_normal_loss']:.4f}")
        nets.append(net); infos.append(info)
    return nets, {"members": infos, "train_sessions": infos[0]["train_sessions"], "train_classes": list(classes),
                  "member_seeds": list(seeds)}


def fit_transition(data: SeqData, classes: tuple = ("normal",)) -> tuple[TransitionModel, dict]:
    m = TransitionModel(data.vocab).fit(data.sequences(train_rows(data, classes)))
    vf = data.part("val_fit")
    vl = m.nll(data.sequences(vf[vf["label_class"] == "normal"]))
    return m, {"best_val_fit_normal_loss": vl, "train_sessions": int(len(train_rows(data, classes))),
               "train_classes": list(classes)}


def calibrate_alerts(scorer: Scorer, data: SeqData, target_fpr: float) -> dict:
    """Choose the aggregation on val_fit and the threshold on val_cal."""
    vf, vc = data.part("val_fit"), data.part("val_cal")
    method, by_method = choose_method(scorer.surprise(data.sequences(vf)), vf["label_binary"].to_numpy())
    sc = session_scores(scorer.surprise(data.sequences(vc)), method)
    thr = choose_threshold(sc, vc["label_binary"].to_numpy(), target_fpr)
    return {"method": method, "val_fit_pr_auc_by_method": by_method, "alert_threshold": thr,
            "target_false_alarm_rate": target_fpr, "chosen_on": "val_cal (non-malicious sessions)",
            "unit": "surprise in nats, aggregated by `method`"}


# ---------------------------------------------------------------- saving and loading
def _sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def save(out: Path, scorer: Scorer, data: SeqData, alerts: dict, info: dict, seed: int, release: str = "") -> dict:
    out.mkdir(parents=True, exist_ok=True)
    for old in ("weights.safetensors", "transition.json"):
        (out / old).unlink(missing_ok=True)
    kind = scorer.kind
    cfg = {"model_type": kind, "gap_edges_seconds": list(GAP_EDGES), "gap_noise_sigma_training": GAP_NOISE_SIGMA,
           "aggregation": alerts["method"], "n_tokens": scorer.vocab.n_tokens, "bos": scorer.vocab.bos,
           "train_classes": info.get("train_classes")}
    if kind == "transition":
        (out / "transition.json").write_text(json.dumps(scorer.trans.to_json()))
    else:
        tensors = {f"m{k}.{name}": t.contiguous() for k, net in enumerate(scorer.nets)
                   for name, t in net.state_dict().items()}
        save_file(tensors, str(out / "weights.safetensors"))
        net0 = scorer.nets[0]
        cfg |= {"cell": net0.cell_type, "architecture": net0.cfg, "members": len(scorer.nets), "combine": scorer.combine,
                "member_seeds": info.get("member_seeds"), "parameters_per_member": net0.n_parameters()}
    (out / "config.json").write_text(json.dumps(cfg, indent=1))
    (out / "vocab.json").write_text(json.dumps(scorer.vocab.to_json(), indent=1))
    (out / "threshold.json").write_text(json.dumps(
        {k: alerts[k] for k in ("alert_threshold", "target_false_alarm_rate", "chosen_on", "unit")} |
        {"method": alerts["method"]}, indent=1))
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    meta = {"model_family": MODEL_FAMILY, "model_type": kind, "release": release,
            "model_version": f"{MODEL_FAMILY}-{release + '-' if release else ''}{out.name}-{data.name}-{stamp}",
            "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "dataset": data.name,
            "dataset_manifest_sha256": _sha(data.path / "manifest.json"), "seed": seed,
            "torch_version": torch.__version__, "aggregation_choice": alerts["val_fit_pr_auc_by_method"], **info}
    (out / "metadata.json").write_text(json.dumps(meta, indent=1, default=float))
    return meta


def load_model(model_dir: str | Path) -> tuple[Scorer, dict, dict, dict]:
    """-> scorer, config, threshold, metadata. Loads weights with safetensors (no code is executed)."""
    d = Path(model_dir)
    cfg = json.loads((d / "config.json").read_text())
    vocab = load_vocab(d / "vocab.json")
    thr = json.loads((d / "threshold.json").read_text())
    meta = json.loads((d / "metadata.json").read_text())
    if tuple(cfg["gap_edges_seconds"]) != GAP_EDGES:
        raise SystemExit("model was trained with different time-gap buckets than this code uses")
    if cfg["model_type"] == "transition":
        return (Scorer("transition", vocab, trans=TransitionModel.from_json(vocab, json.loads((d / "transition.json").read_text()))),
                cfg, thr, meta)
    w = load_file(str(d / "weights.safetensors"))
    n_members = cfg.get("members", 1)
    nets = []
    for k in range(n_members):
        net = SeqModel(vocab, cfg["cell"], cfg["architecture"])
        pre = f"m{k}."
        state = {n[len(pre):]: t for n, t in w.items() if n.startswith(pre)} if n_members > 1 or any(
            n.startswith("m0.") for n in w) else w                      # gru_v1 files have no member prefix
        net.load_state_dict(state)
        net.eval()
        nets.append(net)
    return Scorer(cfg["model_type"], vocab, nets=nets, combine=cfg.get("combine", "prob")), cfg, thr, meta


def train_and_save(data: SeqData, out: Path, kind: str, target_fpr: float = 0.01, seed: int = 42,
                   cfg: dict | None = None, train_cfg: dict | None = None, log=print,
                   classes: tuple = ("normal",), members: int = 1, release: str = "") -> tuple[Scorer, dict]:
    t0 = time.time()
    if kind == "transition":
        m, info = fit_transition(data, classes)
        scorer = Scorer("transition", data.vocab, trans=m)
    else:
        nets, info = fit_ensemble(data, kind, [seed + k for k in range(members)], classes, cfg, train_cfg, log)
        scorer = Scorer(kind, data.vocab, nets=nets)
    alerts = calibrate_alerts(scorer, data, target_fpr)
    info["training_seconds"] = round(time.time() - t0, 1)
    meta = save(out, scorer, data, alerts, info, seed, release)
    log(f"  {out.name}: method {alerts['method']}, threshold {alerts['alert_threshold']:.4f}, "
        f"{info['training_seconds']} s")
    return scorer, meta


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--cell", choices=["gru", "lstm", "transition"], default="gru")
    ap.add_argument("--train-on", choices=sorted(TRAIN_ON), default="legitimate")
    ap.add_argument("--members", type=int, default=3)
    ap.add_argument("--target-fpr", type=float, default=0.01)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    train_and_save(load_sequences(a.dataset), Path(a.out), a.cell, a.target_fpr, a.seed,
                   classes=TRAIN_ON[a.train_on], members=a.members)


if __name__ == "__main__":
    main()
