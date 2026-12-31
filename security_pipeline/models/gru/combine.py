"""
Phase 4B experiment: how to turn the members of a trained GRU ensemble into one decision, without retraining.

    python -m security_pipeline.models.gru.combine --dataset datasets/v1.3 \
        --source security_pipeline/artifacts/gru_v4/gru

Why: in gru_v4 the 3-member ensemble scored lower than each member alone (test PR-AUC 0.894 against 0.93). The
ensemble averages the members' PROBABILITIES, so an event counts as surprising only if every member finds it
surprising. This experiment checks whether another combination fixes that, or whether one member is better.

Candidates, all built from the SAME saved members:
    ensemble_prob      average of probabilities (how the source model combines them)
    ensemble_logmean   average of log-probabilities = the members' mean surprise
    member_<seed>      each member alone

Every candidate is calibrated exactly like a trained model: aggregation chosen on val_fit (PR-AUC), alert
threshold on val_cal (false-alarm rule). The WINNER is the highest PR-AUC on val_fit; on a tie the ensembles come
first (they are more stable between trainings). Test data is not used for the choice. Only the winner is evaluated
on test, test_unseen and the fault set, and saved in the usual GRU format, so the dashboard and the comparisons
can use it like any trained model.

Results go to the next numbered folder (security_pipeline/artifacts/gru_vN) unless --out is given:
    gru/                    the winner (config.json records `combine` and the members it uses)
    metrics/selection.json  every candidate on validation data
    metrics/gru.json        the winner on test, test_unseen and the fault set
    predictions/gru.csv     per-session predictions of the winner (used by the context-rules comparison)
    REPORT.md, summary.json
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

from .. import versioning
from .evaluate import predict_frame, report, session_point
from .scoring import session_scores
from .sequence_dataset import duplicate_report, load_sequences
from .train import TRAIN_ON, Scorer, calibrate_alerts, load_model, save

ORDER = {"ensemble_logmean": 0, "ensemble_prob": 1}             # tie-break: ensembles first


def candidates(src: Scorer, seeds: list) -> dict[str, Scorer]:
    c = {"ensemble_prob": src.combined("prob"), "ensemble_logmean": src.combined("logmean")}
    for k, seed in enumerate(seeds):
        c[f"member_{seed}"] = src.member(k)
    return c


def validate(name: str, sc: Scorer, data, target_fpr: float) -> dict:
    al = calibrate_alerts(sc, data, target_fpr)
    vc = data.part("val_cal")
    s = session_scores(sc.surprise(data.sequences(vc)), al["method"])
    p = session_point(vc["label_binary"].to_numpy(), s, al["alert_threshold"])
    return {"candidate": name, "members": len(sc.nets), "combine": sc.combine, "method": al["method"],
            "alert_threshold": al["alert_threshold"], "val_fit_pr_auc": al["val_fit_pr_auc_by_method"][al["method"]],
            "val_fit_pr_auc_by_method": al["val_fit_pr_auc_by_method"], "val_cal_recall": p["recall"],
            "val_cal_false_alarm_rate": p["false_alarm_rate"], "_alerts": al}


def pick(rows: list[dict]) -> dict:
    return max(rows, key=lambda r: (round(r["val_fit_pr_auc"], 6), -ORDER.get(r["candidate"], 9)))


def _f(x, pct=False):
    return "n/a" if x is None else (f"{x:.1%}" if pct else f"{x:.3f}")


def write_report(out: Path, S: dict) -> None:
    L = [f"# Phase 4B experiment: combining the GRU ensemble (`{S['version']}`)", "",
         f"Dataset `{S['dataset']}`. Members taken unchanged from `{S['source']}` (no retraining). "
         f"Every candidate: aggregation chosen on val_fit, threshold on val_cal (false-alarm rule "
         f"{S['target_fpr']:.1%}). Winner = highest PR-AUC on val_fit; test data not used for the choice.", "",
         "## Candidates on validation data", "",
         "| Candidate | Members | Combination | Aggregation | val_fit PR-AUC | val_cal recall | val_cal false alarms |",
         "|---|---|---|---|---|---|---|"]
    for r in S["selection"]:
        mark = " **(winner)**" if r["candidate"] == S["winner"] else ""
        L.append(f"| {r['candidate']}{mark} | {r['members']} | {r['combine'] if r['members'] > 1 else '-'} | "
                 f"{r['method']} | {_f(r['val_fit_pr_auc'])} | {_f(r['val_cal_recall'], True)} | "
                 f"{_f(r['val_cal_false_alarm_rate'], True)} |")
    w, b = S["winner_test"], S.get("source_test")
    L += ["", f"## The winner (`{S['winner']}`) on held-back data", "",
          "| Model | Test PR-AUC | Test recall | Test false alarms | Unseen recall | Breach recall (fault set) |",
          "|---|---|---|---|---|---|"]
    for lab, r in (("source model (`" + S["source_label"] + "`, ensemble_prob)", b), (f"{S['winner']} ({S['version']})", w)):
        if r:
            L.append(f"| {lab} | {_f(r['test_pr_auc'])} | {_f(r['test_recall'], True)} | "
                     f"{_f(r['test_false_alarm_rate'], True)} | {_f(r['unseen_recall'], True)} | "
                     f"{_f(r['breach_recall'], True)} |")
    L += ["", "## Winner per family on test", "", "| Family | Sessions | Flagged (malicious) | Flagged (non-malicious) |",
          "|---|---|---|---|"]
    for r in S["winner_per_family"]:
        L.append(f"| {r['family']} | {r['sessions']} | {_f(r['flagged_malicious'], True)} | "
                 f"{_f(r['flagged_non_malicious'], True)} |")
    L += ["", f"Total time: {S['seconds']:.0f} s."]
    (out / "REPORT.md").write_text("\n".join(L) + "\n")


def brief(rep: dict) -> dict:
    t, u, f = rep["test"], rep.get("test_unseen", {}), rep.get("faults", {})
    return {"test_pr_auc": t["pr_auc"], "test_recall": t["recall"], "test_false_alarm_rate": t["false_alarm_rate"],
            "unseen_recall": u.get("recall"), "breach_recall": f.get("recall_on_breach_sessions")}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True, help="the dataset the source model was trained on, e.g. datasets/v1.3")
    ap.add_argument("--source", required=True, help="a saved GRU ensemble, e.g. security_pipeline/artifacts/gru_v4/gru")
    ap.add_argument("--out", help="result folder (default: next free security_pipeline/artifacts/gru_vN)")
    ap.add_argument("--target-fpr", type=float, default=0.01)
    ap.add_argument("--bootstrap", type=int, default=1000)
    a = ap.parse_args()
    t0 = time.time()
    out = Path(a.out) if a.out else versioning.next_dir("gru")
    if (out / "summary.json").exists():
        raise SystemExit(f"{out} already contains results; choose another --out or leave it out for the next free number")
    src_dir = Path(a.source)
    src, cfg, _, src_meta = load_model(src_dir)
    if src.kind == "transition" or len(src.nets) < 2:
        raise SystemExit(f"{src_dir} is not an ensemble of sequence networks")
    data = load_sequences(a.dataset)
    if src_meta.get("dataset") != data.name:
        raise SystemExit(f"{src_dir} was trained on {src_meta.get('dataset')}, not {data.name}: use the same dataset "
                         "(its validation data is what the candidates are calibrated on)")
    duplicate_report(data, TRAIN_ON["legitimate"])                 # adds the duplicate flag the report uses
    seeds = cfg.get("member_seeds") or list(range(len(src.nets)))
    version = versioning.label(out)
    print(f"results -> {out}   (members from {src_dir}, {len(src.nets)} networks, seeds {seeds})")

    print("[1/3] calibrating every candidate on validation data")
    rows, scorers = [], candidates(src, seeds)
    for name, sc in scorers.items():
        r = validate(name, sc, data, a.target_fpr)
        rows.append(r)
        print(f"  {name:17} {r['method']:6} val_fit PR-AUC {_f(r['val_fit_pr_auc'])}  "
              f"val_cal recall {_f(r['val_cal_recall'])}  false alarms {_f(r['val_cal_false_alarm_rate'], True)}")
    win = pick(rows)
    print(f"  winner: {win['candidate']}")

    print("[2/3] the winner on test, test_unseen and the fault set; saving it")
    sc, al = scorers[win["candidate"]], win["_alerts"]
    member_seeds = seeds if len(sc.nets) > 1 else [seeds[[f"member_{s}" for s in seeds].index(win["candidate"])]]
    info = {"train_classes": cfg.get("train_classes"), "member_seeds": member_seeds, "retrained": False,
            "derived_from": src_meta.get("model_version"), "selection": win["candidate"],
            "selection_rule": "highest val_fit PR-AUC among ensemble_prob, ensemble_logmean and single members"}
    for k in ("train_sessions", "members"):
        if k in src_meta:
            info[f"source_{k}"] = src_meta[k] if k != "members" else [
                {x: m[x] for x in ("seed", "best_epoch", "best_val_fit_normal_loss") if x in m} for m in src_meta[k]]
    meta = save(out / "gru", sc, data, al, info, member_seeds[0], release=version)
    pf, _ = predict_frame(sc, data, al["method"], al["alert_threshold"])
    rep = report("gru", pf, al["alert_threshold"], al["method"], a.bootstrap)
    rep |= {"model_version": meta["model_version"], "candidate": win["candidate"], "combine": sc.combine,
            "members": len(sc.nets), "retrained": False, "derived_from": src_meta.get("model_version")}
    (out / "metrics").mkdir(parents=True, exist_ok=True)
    (out / "predictions").mkdir(parents=True, exist_ok=True)
    (out / "metrics" / "gru.json").write_text(json.dumps(rep, indent=1, default=float))
    sel = [{k: v for k, v in r.items() if k != "_alerts"} for r in rows]
    (out / "metrics" / "selection.json").write_text(json.dumps(sel, indent=1, default=float))
    pf.drop(columns=["idx"]).to_csv(out / "predictions" / "gru.csv", index=False)

    print("[3/3] REPORT.md and summary.json")
    src_metrics = src_dir.parent / "metrics" / "gru.json"
    S = {"version": version, "dataset": data.name, "source": str(src_dir), "source_label": versioning.label(src_dir.parent),
         "source_model_version": src_meta.get("model_version"), "target_fpr": a.target_fpr, "selection": sel,
         "winner": win["candidate"], "winner_model_version": meta["model_version"], "winner_test": brief(rep),
         "source_test": brief(json.loads(src_metrics.read_text())) if src_metrics.exists() else None,
         "winner_per_family": [{"family": r["family"], "sessions": r["sessions"],
                                "flagged_malicious": r["flagged_malicious"],
                                "flagged_non_malicious": r["flagged_non_malicious"]} for r in rep["test"]["per_family"]],
         "seconds": time.time() - t0}
    (out / "summary.json").write_text(json.dumps(S, indent=1, default=float))
    write_report(out, S)
    w = S["winner_test"]
    print(f"done in {S['seconds']:.0f} s: {win['candidate']}  test PR-AUC {_f(w['test_pr_auc'])}  recall "
          f"{_f(w['test_recall'])}  false alarms {_f(w['test_false_alarm_rate'], True)}  breach recall {_f(w['breach_recall'])}")


if __name__ == "__main__":
    main()
