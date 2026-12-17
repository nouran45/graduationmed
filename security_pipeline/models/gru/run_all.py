"""
Phase 4B in one command.

    python -m security_pipeline.models.gru.run_all --dataset datasets/v1.1 \
        --cross-train datasets/v1.0 --cross-test datasets/v2.0

Results go to the next numbered folder (security_pipeline/artifacts/gru_v2, gru_v3, ...) unless --out is given.
The comparison with XGBoost uses the newest security_pipeline/artifacts/xgboost_vN/binary_pre unless --xgb is
given (--no-xgb skips it).

Models (all judged at session level):
    gru              MAIN: GRU ensemble (3 members) trained on all legitimate sessions (normal + benign anomalies)
    gru_normal_only  the same GRU ensemble trained on normal sessions only (the literal reading of the plan)
    lstm             LSTM ensemble, same size, same training data as the main model (plan step 9, E5)
    transition       counts of which event follows which, same training data (plan step 9)

Steps
    1/8  load sessions, duplicate check
    2/8  train and evaluate the four models (test, unseen families, fault set), save per-session predictions
    3/8  the main model's members one by one: how much single trainings differ (why the ensemble is used)
    4/8  operating points, example timelines and what triggered each alert (main and normal-only models)
    5/8  learning curve (25-100% of the training runs, validation data only): is the dataset big enough?
    6/8  comparison with XGBoost (Phase 4A) on the same sessions, for every model
    7/8  cross-batch: main model trained on one batch, tested on the other (optional)
    8/8  speed, REPORT.md, summary.json, figures and tables
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np

from .. import versioning
from .evaluate import (alert_triggers, bootstrap, compare_with_xgb, example_timelines, operating_points, per_family,
                       predict_frame, report, session_point, with_xgb, xgb_session_alerts)
from .learning_curve import learning_curve
from .predict import GRUDetector
from .scoring import session_scores
from .sequence_dataset import duplicate_report, load_sequences
from .train import TRAIN_ON, calibrate_alerts, train_and_save

MAIN = "gru"
# name, kind, trained on, ensemble?
MODELS = (("transition", "transition", "legitimate", False), ("lstm", "lstm", "legitimate", True),
          ("gru_normal_only", "gru", "normal", True), ("gru", "gru", "legitimate", True))
LABEL = {"transition": "Transition counts (baseline)", "lstm": "LSTM ensemble (baseline)",
         "gru_normal_only": "GRU ensemble, normal sessions only", "gru": "GRU ensemble (main)"}
TRAINED = {"legitimate": "normal + benign", "normal": "normal only"}


def _f(x, d=3):
    return "n/a" if x is None else f"{x:.{d}f}"


def _pct(x, d=2):
    return "n/a" if x is None else f"{100 * x:.{d}f}%"


def _ci(ci, k):
    return f" ({_f(ci[k][0])}-{_f(ci[k][1])})" if ci and ci.get(k) else ""


def latency(model_dir: Path, data, n: int = 200) -> dict:
    det = GRUDetector(model_dir)
    inv = {v: k for k, v in det.vocab.tokens.items()}
    per_event = []
    for s in data.sequences(data.part("test").head(n)):
        st, t = det.open_session(), 0.0
        for i in range(len(s["tokens"])):
            t += s["dts"][i]
            ev = {"event_type": inv.get(s["tokens"][i], "?"), "outcome": det.vocab.outcomes[s["outcomes"][i]],
                  "status_code": s["status"][i] * 100, "ts": t}
            t0 = time.perf_counter()
            st.update(ev)
            per_event.append((time.perf_counter() - t0) * 1000)
    return {"ms_per_event_live_median": float(np.median(per_event)),
            "ms_per_event_live_p95": float(np.percentile(per_event, 95)), "events_timed": len(per_event),
            "members": len(det.scorer.nets)}


def _summary(rows: list[dict], keys) -> dict:
    out = {}
    for k in keys:
        v = np.array([r[k] for r in rows if r.get(k) is not None], dtype=float)
        if len(v):
            out[k] = {"mean": float(v.mean()), "std": float(v.std(ddof=1)) if len(v) > 1 else 0.0,
                      "min": float(v.min()), "max": float(v.max())}
    return out


def _row(r: dict) -> dict:
    return {"test_pr_auc": r["test"]["pr_auc"], "test_recall": r["test"]["recall"],
            "test_false_alarm_rate": r["test"]["false_alarm_rate"],
            "unseen_recall": (r.get("test_unseen") or {}).get("recall"),
            "breach_recall": (r.get("faults") or {}).get("recall_on_breach_sessions")}


def write_report(out: Path, S: dict) -> None:
    L = [f"# Phase 4B: GRU session-sequence anomaly detector: results (`{S['version']}`)", "",
         f"Dataset `{S['dataset']}`. All results are per SESSION. Main model: GRU ensemble of {S['members']} trained on all "
         "legitimate sessions (normal + benign anomalies).",
         f"Alert threshold: false-alarm rule {S['target_fpr']:.1%} on validation sessions (`val_cal`). "
         "Numbers in brackets are 95% intervals (resampling whole runs).", "",
         "## Models on `test` (known attack families)", "",
         "| Model | Trained on | Score | PR-AUC | ROC-AUC | Recall | False alerts per 1,000 legitimate sessions | Precision |",
         "|---|---|---|---|---|---|---|---|"]
    for k, _, tr, _ in MODELS:
        r = S["models"][k]; t = r["test"]; ci = t.get("ci95")
        L.append(f"| {LABEL[k]} | {TRAINED[tr]} | {r['method']} | {_f(t['pr_auc'])}{_ci(ci, 'pr_auc')} | {_f(t['roc_auc'])} | "
                 f"{_f(t['recall'])}{_ci(ci, 'recall')} | {_f(t['false_alerts_per_1000_legitimate_sessions'], 1)} | {_f(t['precision'])} |")
    L += ["", "## Beyond the known families", "",
          "| Model | Unseen families: recall | Unseen: PR-AUC vs test normal | Fault set: recall on breach sessions | Fault set: false alerts per 1,000 |",
          "|---|---|---|---|---|"]
    for k, *_ in MODELS:
        r = S["models"][k]; u = r.get("test_unseen", {}); fa = r.get("faults", {})
        L.append(f"| {LABEL[k]} | {_f(u.get('recall'))}{_ci(u.get('ci95'), 'recall')} | {_f((u.get('vs_test_non_malicious') or {}).get('pr_auc'))} | "
                 f"{_f(fa.get('recall_on_breach_sessions'))} | {_f(fa.get('false_alerts_per_1000_legitimate_sessions'), 1)} |")

    sm = S.get("single_members")
    if sm:
        L += ["", f"## Why an ensemble: the {len(sm['members'])} members of the main model on their own", "",
              "| Model | Test PR-AUC | Test recall | Test FAR | Unseen recall | Breach recall |", "|---|---|---|---|---|---|"]
        for r in sm["members"]:
            L.append(f"| single network, seed {r['seed']} | {_f(r['test_pr_auc'])} | {_f(r['test_recall'])} | "
                     f"{_pct(r['test_false_alarm_rate'])} | {_f(r['unseen_recall'])} | {_f(r['breach_recall'])} |")
        e = sm["ensemble"]
        L.append(f"| **ensemble (main)** | {_f(e['test_pr_auc'])} | {_f(e['test_recall'])} | {_pct(e['test_false_alarm_rate'])} | "
                 f"{_f(e['unseen_recall'])} | {_f(e['breach_recall'])} |")

    g = S["models"][MAIN]
    L += ["", "## Main model: detection delay", "", "Events from the first malicious event of a session to the alert "
          "(0 = alert on the first malicious event; negative = before it).", "",
          "| Split | Detected sessions | Median events | Within 3 events | Median seconds |", "|---|---|---|---|---|"]
    for p in ("test", "test_unseen"):
        d = (g.get(p) or {}).get("detection_delay") or {}
        if d.get("detected_sessions"):
            L.append(f"| {p} | {d['detected_sessions']} | {d['median_events']:.0f} | {_pct(d['share_within_3_events'], 1)} | "
                     f"{d['median_seconds']:.1f} |")

    tr = S.get("triggers", {})
    for name in (MAIN, "gru_normal_only"):
        t = tr.get(name)
        if not t:
            continue
        L += ["", f"## What set off the alerts: {LABEL[name]}", "",
              "The event that pushed the running score over the threshold, with the event before it. An alert before "
              "the attack started would mean the model reacts to something other than the attack.", ""]
        for p in ("test", "test_unseen", "faults"):
            if p not in t:
                continue
            x = t[p]
            L += [f"**{p}**: {x['alerted']} of {x['attack_sessions']} attack sessions alerted, "
                  f"{x['alerted_before_attack_started']} before the attack started.", "",
                  "| Sessions | Family | Trigger (previous event -> event) | When |", "|---|---|---|---|"]
            L += [f"| {r['sessions']} | {r['family']} | `{r['trigger']}` | {r['phase']} |" for r in x["top_triggers"]]
            if x.get("false_alarm_triggers"):
                L += ["", "False alarms on test:", "", "| Sessions | Scenario | Trigger |", "|---|---|---|"]
                L += [f"| {r['sessions']} | {r['family']} | `{r['trigger']}` |" for r in x["false_alarm_triggers"]]
            L.append("")

    L += ["## Main model per family", "", "| Split | Family | Sessions | Flagged (malicious) | Flagged (non-malicious) |",
          "|---|---|---|---|---|"]
    for p in ("test", "test_unseen", "faults"):
        for r in (g.get(p) or {}).get("per_family", []):
            L.append(f"| {p} | {r['family']} | {r['sessions']} | {_pct(r['flagged_malicious'], 1)} | {_pct(r['flagged_non_malicious'], 1)} |")
    L += ["", "## Main model operating points", "",
          "| Rule (on val_cal) | Threshold | Recall | FAR | False alerts | Unseen recall | Breach recall |", "|---|---|---|---|---|---|---|"]
    for o in S["operating_points"]:
        L.append(f"| {o['rule']} | {o['threshold']:.3f} | {_f(o['recall'])} | {_pct(o['false_alarm_rate'])} | {o['false_alerts']} | "
                 f"{_f(o['unseen_recall'])} | {_f(o['breach_recall'])} |")

    lc = S.get("learning_curve")
    if lc:
        rng = lambda v, d=3: "n/a" if v is None else f"{v['mean']:.{d}f} ({v['min']:.{d}f}-{v['max']:.{d}f})"
        L += ["", "## Learning curve: is the dataset big enough? (validation data only)", "",
              f"Single GRU networks retrained on part of the training runs, seeds {lc['seeds']}; mean over seeds, range in brackets.", "",
              "| Share of training runs | Training sessions | Next-event loss on val_cal normal (lower is better) | PR-AUC on val_cal | Recall on val_fit |",
              "|---|---|---|---|---|"]
        for r in lc["summary"]:
            L.append(f"| {r['fraction']:.0%} | {r['train_sessions']} | {rng(r['val_cal_normal_loss'], 4)} | "
                     f"{rng(r['val_cal_pr_auc'])} | {rng(r['val_fit_recall'])} |")
        L += ["", f"Verdict (75% vs 100%, compared with the difference between seeds): **{lc['verdict']['conclusion']}**."]

    x = S.get("xgb_comparison")
    if x:
        L += ["", f"## Sequence models and XGBoost (`{x['xgb_version']}`) on the same sessions", "",
              "XGBoost flags a session if any of its requests reaches its alert threshold. \"Only seq.\" = attack sessions "
              "caught by the sequence model and missed by XGBoost.", "",
              "| Model | Split | Attack sessions | Model recall | XGBoost recall | Either | Only seq. | FAR model | FAR XGBoost | FAR either |",
              "|---|---|---|---|---|---|---|---|---|---|"]
        for k, *_ in MODELS:
            for p in ("test", "test_unseen", "faults"):
                r = x["models"].get(k, {}).get(p)
                if r:
                    L.append(f"| {LABEL[k]} | {p} | {r['sessions']} | {_f(r['gru_recall'])} | {_f(r['xgb_recall'])} | {_f(r['either_recall'])} | "
                             f"{r['only_gru']} | {_pct(r['gru_false_alarm_rate'])} | {_pct(r['xgb_false_alarm_rate'])} | {_pct(r['either_false_alarm_rate'])} |")
    c = S.get("cross")
    if c:
        L += ["", f"## Cross-batch: main model trained on `{c['train']}`, tested on all of `{c['test']}`", "",
              "| PR-AUC | Recall | False alerts per 1,000 | Own test PR-AUC |", "|---|---|---|---|",
              f"| {_f(c['all']['pr_auc'])} | {_f(c['all']['recall'])} | {_f(c['all']['false_alerts_per_1000_legitimate_sessions'], 1)} | "
              f"{_f(c['own_test_pr_auc'])} |"]
    dup = S["duplicates"].get("test", {})
    L += ["", "## Checks", "",
          f"- Test sessions identical to a legitimate training session: {_pct(dup.get('share'), 1)} "
          f"(non-malicious {_pct(dup.get('share_non_malicious'), 1)}, malicious {_pct(dup.get('share_malicious'), 1)}). "
          f"Main model on test without them: PR-AUC {_f(g['test']['without_duplicates_of_training']['pr_auc'])}, "
          f"false-alarm rate {_pct(g['test']['without_duplicates_of_training']['false_alarm_rate'])}.",
          f"- One-event sessions in test: false-alarm rate {_pct((g['test']['by_length'].get('one_event') or {}).get('false_alarm_rate'))}; "
          f"sessions with 2+ events: recall {_f((g['test']['by_length'].get('two_or_more_events') or {}).get('recall'))}.",
          f"- Speed: {S['latency']['ms_per_event_live_median']:.3f} ms per event scored live with {S['latency']['members']} members "
          f"(median; 95th percentile {S['latency']['ms_per_event_live_p95']:.3f} ms).", f"- Total time: {S['seconds']:.0f} s."]
    (out / "REPORT.md").write_text("\n".join(L) + "\n")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--out", help="result folder (default: next free security_pipeline/artifacts/gru_vN)")
    ap.add_argument("--xgb", help="Phase 4A binary_pre folder (default: newest security_pipeline/artifacts/xgboost_vN/binary_pre)")
    ap.add_argument("--no-xgb", action="store_true")
    ap.add_argument("--cross-train")
    ap.add_argument("--cross-test")
    ap.add_argument("--members", type=int, default=3, help="networks per ensemble")
    ap.add_argument("--target-fpr", type=float, default=0.01)
    ap.add_argument("--bootstrap", type=int, default=1000)
    ap.add_argument("--no-learning-curve", action="store_true", help="skip the learning curve (saves a few minutes)")
    ap.add_argument("--seed", type=int, default=42)
    a = ap.parse_args()
    t_start = time.time()
    out = Path(a.out) if a.out else versioning.next_dir("gru")
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} already contains results; choose another --out or leave it out for the next free number")
    version = versioning.label(out)
    xgb_dir = None if a.no_xgb else (Path(a.xgb) if a.xgb else
                                     (versioning.latest_dir("xgboost") / "binary_pre" if versioning.latest_dir("xgboost") else None))
    if xgb_dir is not None and not (xgb_dir / "model.json").exists():
        raise SystemExit(f"no XGBoost model in {xgb_dir}; give --xgb DIR or --no-xgb")
    (out / "metrics").mkdir(parents=True, exist_ok=True)
    (out / "predictions").mkdir(parents=True, exist_ok=True)
    log = print
    log(f"results -> {out}   (version {version})" + (f"; XGBoost for comparison: {xgb_dir}" if xgb_dir else ""))

    log("[1/8] loading sessions")
    data = load_sequences(a.dataset)
    dup = duplicate_report(data, TRAIN_ON["legitimate"])
    counts = data.frame.groupby(["part", "label_binary"]).size().unstack(fill_value=0)
    log(counts.rename(columns={0: "non-malicious", 1: "malicious"}).to_string())
    log(f"  vocabulary: {data.vocab.n_tokens} event ids; test sessions identical to a training session: "
        f"{dup.get('test', {}).get('share', 0):.1%}")
    S = {"version": version, "dataset": data.name, "target_fpr": a.target_fpr, "members": a.members, "duplicates": dup,
         "models": {}, "sessions": {p: {str(k): int(v) for k, v in r.items()} for p, r in counts.iterrows()}}

    preds, surprises, scorers = {}, {}, {}
    log("[2/8] training and evaluating the sequence models")
    for name, kind, train_on, ens in MODELS:
        log(f"  {name} ({kind}, trained on {TRAINED[train_on]}{f', {a.members} members' if ens else ''})")
        sc, meta = train_and_save(data, out / name, kind, a.target_fpr, a.seed, log=log, classes=TRAIN_ON[train_on],
                                  members=a.members if ens else 1, release=version)
        thr = json.loads((out / name / "threshold.json").read_text())
        pf, su = predict_frame(sc, data, thr["method"], thr["alert_threshold"])
        rep = report(name, pf, thr["alert_threshold"], thr["method"], a.bootstrap)
        rep |= {"model_version": meta["model_version"], "aggregation_choice": meta["aggregation_choice"],
                "trained_on": TRAINED[train_on], "members": len(sc.nets) if sc.nets else None}
        if kind != "transition":
            rep["training"] = {"train_sessions": meta["train_sessions"], "training_seconds": meta["training_seconds"],
                               "members": [{k: m[k] for k in ("seed", "best_epoch", "best_val_fit_normal_loss")} for m in meta["members"]]}
            rep["history"] = meta["members"][0]["history"]
        (out / "metrics" / f"{name}.json").write_text(json.dumps(rep, indent=1, default=float))
        pf.drop(columns=["idx"]).to_csv(out / "predictions" / f"{name}.csv", index=False)
        S["models"][name] = {k: v for k, v in rep.items() if k != "history"}
        preds[name], surprises[name], scorers[name] = pf, su, sc
        t = rep["test"]
        log(f"    test PR-AUC {_f(t['pr_auc'])}  recall {_f(t['recall'])}  FAR {_pct(t['false_alarm_rate'])}  "
            f"unseen recall {_f(rep.get('test_unseen', {}).get('recall'))}  "
            f"breach recall {_f(rep.get('faults', {}).get('recall_on_breach_sessions'))}")

    log("[3/8] the main model's members on their own")
    main_sc = scorers[MAIN]
    members = []
    for k, net in enumerate(main_sc.nets):
        one = main_sc.member(k)
        al = calibrate_alerts(one, data, a.target_fpr)
        pf, _ = predict_frame(one, data, al["method"], al["alert_threshold"], parts=("test", "test_unseen", "faults"))
        r = report(f"member{k}", pf, al["alert_threshold"], al["method"], n_boot=0)
        members.append({"seed": a.seed + k, "method": al["method"], **_row(r)})
        log(f"    seed {a.seed + k}: test recall {_f(members[-1]['test_recall'])}, unseen {_f(members[-1]['unseen_recall'])}, "
            f"breach {_f(members[-1]['breach_recall'])}")
    keys = ("test_pr_auc", "test_recall", "test_false_alarm_rate", "unseen_recall", "breach_recall")
    S["single_members"] = {"members": members, "summary": _summary(members, keys), "ensemble": _row(S["models"][MAIN])}
    (out / "metrics" / "single_members.json").write_text(json.dumps(S["single_members"], indent=1))

    log("[4/8] operating points, example timelines, alert triggers")
    S["operating_points"] = operating_points(preds[MAIN])
    (out / "metrics" / "operating_points.json").write_text(json.dumps(S["operating_points"], indent=1))
    gm = S["models"][MAIN]
    (out / "metrics" / "examples.json").write_text(json.dumps(
        example_timelines(preds[MAIN], surprises[MAIN], data, gm["method"]), indent=1))
    S["triggers"] = {n: alert_triggers(scorers[n], data, S["models"][n]["method"], S["models"][n]["alert_threshold"])
                     for n in (MAIN, "gru_normal_only")}
    (out / "metrics" / "triggers.json").write_text(json.dumps(S["triggers"], indent=1))

    if not a.no_learning_curve:
        log("[5/8] learning curve (validation data only)")
        reuse = {a.seed + k: main_sc.member(k) for k in range(min(2, len(main_sc.nets)))}
        lc = learning_curve(data, gm["method"], a.target_fpr, seeds=(a.seed, a.seed + 1), reuse=reuse, log=log,
                            classes=TRAIN_ON["legitimate"])
        S["learning_curve"] = lc
        (out / "metrics" / "learning_curve.json").write_text(json.dumps(lc, indent=1))
        log(f"  -> {lc['verdict']['conclusion']}")
    else:
        log("[5/8] learning curve skipped")

    if xgb_dir is not None:
        log(f"[6/8] comparison with XGBoost ({xgb_dir})")
        xg, xver, xthr = xgb_session_alerts(xgb_dir, a.dataset)
        cmp = {"xgb_model": xver, "xgb_version": versioning.label(xgb_dir.parent), "xgb_threshold": xthr,
               "models": {n: compare_with_xgb(preds[n], xg) for n, *_ in MODELS}}
        S["xgb_comparison"] = cmp
        (out / "metrics" / "xgb_comparison.json").write_text(json.dumps(cmp, indent=1))
        with_xgb(preds[MAIN], xg).drop(columns=["idx"]).to_csv(out / "predictions" / "gru_with_xgb.csv", index=False)
        for p in ("test", "test_unseen", "faults"):
            r = cmp["models"][MAIN].get(p)
            if r:
                log(f"  {p}: GRU {_f(r['gru_recall'])}  XGBoost {_f(r['xgb_recall'])}  either {_f(r['either_recall'])}  "
                    f"caught only by GRU {r['only_gru']}")
    else:
        log("[6/8] comparison with XGBoost skipped")

    if a.cross_train and a.cross_test:
        log("[7/8] cross-batch")
        ctr, cte = load_sequences(a.cross_train), load_sequences(a.cross_test)
        if ctr.vocab.tokens != cte.vocab.tokens:
            raise SystemExit("the two batches use different vocabularies")
        duplicate_report(ctr, TRAIN_ON["legitimate"])
        sc, _ = train_and_save(ctr, out / f"cross_{ctr.name}", "gru", a.target_fpr, a.seed, log=log,
                               classes=TRAIN_ON["legitimate"], members=a.members, release=version)
        thr = json.loads((out / f"cross_{ctr.name}" / "threshold.json").read_text())
        own, _ = predict_frame(sc, ctr, thr["method"], thr["alert_threshold"], parts=("test",))
        allr = cte.part("all")
        s = session_scores(sc.surprise(cte.sequences(allr)), thr["method"])
        S["cross"] = {"train": ctr.name, "test": cte.name, "method": thr["method"], "threshold": thr["alert_threshold"],
                      "own_test_pr_auc": session_point(own["label_binary"].to_numpy(), own["score"].to_numpy(), thr["alert_threshold"])["pr_auc"],
                      "all": {**session_point(allr["label_binary"].to_numpy(), s, thr["alert_threshold"]),
                              "ci95": bootstrap(allr, s, thr["alert_threshold"], a.bootstrap) if a.bootstrap else None},
                      "per_family": per_family(allr, s, thr["alert_threshold"])}
        (out / "metrics" / f"cross_{ctr.name}.json").write_text(json.dumps(S["cross"], indent=1))
        log(f"  PR-AUC {_f(S['cross']['all']['pr_auc'])} (own test {_f(S['cross']['own_test_pr_auc'])}), "
            f"recall {_f(S['cross']['all']['recall'])}, FAR {_pct(S['cross']['all']['false_alarm_rate'])}")
    else:
        log("[7/8] cross-batch skipped (no --cross-train/--cross-test)")

    log("[8/8] speed, report, figures")
    S["latency"] = latency(out / MAIN, data)
    S["seconds"] = round(time.time() - t_start, 1)
    (out / "summary.json").write_text(json.dumps(S, indent=1, default=float))
    write_report(out, S)
    from .plots import make_all
    written = make_all(out)
    log(f"done in {S['seconds']:.0f} s: {out / 'REPORT.md'}, {len(written)} figure/table files")


if __name__ == "__main__":
    main()
