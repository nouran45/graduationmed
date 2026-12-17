"""
Phase 4B learning curve: is the dataset big enough for the GRU?

The GRU is retrained on 25%, 50%, 75% and 100% of its training sessions (single networks, not ensembles) (whole runs are kept or dropped
together, so the smaller sets are not just thinned-out copies of the same runs). Each size is trained with two
random seeds. Every model is judged on VALIDATION data only, so the decision "do we need more data?" never looks
at the test split:

    val_cal_normal_loss   how well it predicts the next event in normal validation sessions it was not tuned on
                          (lower = better; early stopping used val_fit, so val_cal is untouched)
    val_cal_pr_auc        how well it ranks malicious above non-malicious val_cal sessions
    val_fit_recall        share of malicious val_fit sessions flagged, with the threshold set on val_cal

Reading it: if the curve is still improving between 75% and 100% by more than the difference between two seeds,
more data would probably help. If it is flat, the amount of normal data is sufficient for this model.
"""
from __future__ import annotations

import numpy as np
from sklearn.metrics import average_precision_score

from .scoring import choose_threshold, session_scores
from .sequence_dataset import SeqData
from .train import Scorer, fit_seq, train_rows

FRACTIONS = (0.25, 0.5, 0.75, 1.0)


def subset(data: SeqData, fraction: float, seed: int) -> SeqData:
    """Same dataset with only `fraction` of the training runs (by run); other splits untouched."""
    if fraction >= 1.0:
        return data
    f = data.frame.copy()
    runs = np.array(sorted(f.loc[f["part"] == "train", "run_id"].unique()))
    keep = set(np.random.default_rng(seed).choice(runs, size=max(1, int(round(fraction * len(runs)))), replace=False))
    drop = (f["part"] == "train") & ~f["run_id"].isin(keep)
    f.loc[drop, "part"] = "train_unused"
    return SeqData(data.name, data.path, data.vocab, data.seqs, f, data.manifest)


def validation_scores(scorer: Scorer, data: SeqData, method: str, target_fpr: float) -> dict:
    vc, vf = data.part("val_cal"), data.part("val_fit")
    su_c = scorer.surprise(data.sequences(vc))
    yc = vc["label_binary"].to_numpy()
    normal = (vc["label_class"] == "normal").to_numpy()
    sc = session_scores(su_c, method)
    thr = choose_threshold(sc, yc, target_fpr)
    sf = session_scores(scorer.surprise(data.sequences(vf)), method)
    yf = vf["label_binary"].to_numpy()
    return {"val_cal_normal_loss": float(np.concatenate([s for s, n in zip(su_c, normal) if n]).mean()),
            "val_cal_pr_auc": float(average_precision_score(yc, sc)) if len(set(yc)) == 2 else None,
            "val_fit_recall": float((sf[yf == 1] >= thr).mean()) if (yf == 1).any() else None}


def learning_curve(data: SeqData, method: str, target_fpr: float, seeds=(42, 43), fractions=FRACTIONS,
                   reuse: dict | None = None, log=print, classes: tuple = ("normal",)) -> dict:
    """reuse: {seed: Scorer} already trained on 100% of the data (saves one training per seed)."""
    rows = []
    n_all = int(len(train_rows(data, classes)))
    for fr in fractions:
        for sd in seeds:
            d = subset(data, fr, sd)
            n = int(len(train_rows(d, classes)))
            if fr >= 1.0 and reuse and sd in reuse:
                scorer = reuse[sd]
            else:
                net, _ = fit_seq(d, "gru", seed=sd, log=lambda *_: None, classes=classes)
                scorer = Scorer("gru", d.vocab, nets=[net])
            r = {"fraction": fr, "seed": sd, "train_sessions": n, **validation_scores(scorer, d, method, target_fpr)}
            rows.append(r)
            log(f"    {fr:4.0%} ({n} sessions), seed {sd}: val_cal loss {r['val_cal_normal_loss']:.4f}  "
                f"PR-AUC {r['val_cal_pr_auc'] if r['val_cal_pr_auc'] is None else round(r['val_cal_pr_auc'], 4)}  "
                f"val_fit recall {r['val_fit_recall'] if r['val_fit_recall'] is None else round(r['val_fit_recall'], 3)}")
    summ = []
    for fr in fractions:
        g = [r for r in rows if r["fraction"] == fr]
        s = {"fraction": fr, "train_sessions": int(np.mean([r["train_sessions"] for r in g]))}
        for k in ("val_cal_normal_loss", "val_cal_pr_auc", "val_fit_recall"):
            v = [r[k] for r in g if r[k] is not None]
            s[k] = {"mean": float(np.mean(v)), "min": float(np.min(v)), "max": float(np.max(v))} if v else None
        summ.append(s)
    return {"method": method, "seeds": list(seeds), "train_classes": list(classes), "train_sessions_total": n_all, "runs": rows,
            "summary": summ, "verdict": verdict(summ)}


def verdict(summ: list[dict]) -> dict:
    """Compare 75% with 100%; a change smaller than the seed-to-seed difference counts as no change."""
    a, b = summ[-2], summ[-1]
    out = {}
    for k, better in (("val_cal_normal_loss", -1), ("val_cal_pr_auc", 1)):
        if a[k] is None or b[k] is None:
            continue
        gain = better * (b[k]["mean"] - a[k]["mean"])
        noise = max(b[k]["max"] - b[k]["min"], a[k]["max"] - a[k]["min"],
                    0.01 * abs(b[k]["mean"]) if k.endswith("loss") else 0.005)
        out[k] = {"gain_75_to_100": float(gain), "seed_noise": float(noise), "still_improving": bool(gain > noise)}
    improving = any(v["still_improving"] for v in out.values())
    out["conclusion"] = ("still improving at 100%: more training data would probably help" if improving else
                         "flat between 75% and 100%: the amount of training data looks sufficient for this model")
    return out
