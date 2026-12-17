"""
Phase 4A in one command: tuning, the final models, baselines, ablation, cross-batch test, evaluation and a report.

    python -m security_pipeline.models.xgboost.run_all --dataset datasets/v1.1 \
        --cross-train datasets/v1.0 --cross-test datasets/v2.0

Writes to the next numbered folder security_pipeline/artifacts/xgboost_vN (or --out):
    best_params.json                  tuning result (PR-AUC on val_fit)
    binary_pre/                       MAIN model: f_* features, usable before the response (for Phase 5)
    binary_post/                      f_* + cur_* (detection after the response)
    multiclass_pre/                   predicted category (five classes)
    binary_pre_ablation/              main model without the strongest single features (shortcut check)
    cross_v1.0/                       trained on --cross-train only, tested on --cross-test (batch check)
    metrics/*.json                    full evaluation of every model and the baselines
    REPORT.md, summary.json           the numbers to read and to send back
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost as xgb

from .. import versioning
from .data import load_dataset
from .evaluate import _cal_proba, baseline_report, binary_report, load_model, multiclass_report
from .operating_points import compute as operating_points
from .operating_points import table as operating_points_table
from .predict import XGBDetector
from .feature_config import ABLATION_FEATURES, CLASSES, feature_columns
from .train import fit_baselines, train_and_save
from .tune import tune


KEEP = ["request_id", "run_id", "family", "label_class", "label_binary", "violation_succeeded"]


def _parts(ds, cross=None):
    parts = {"val_cal": ds.part("val_cal"), "test": ds.part("test"), "test_unseen": ds.part("test_unseen")}
    if ds.faults is not None:
        parts["faults"] = ds.part("faults")
    if cross is not None:
        parts["cross"] = cross.part("all")
    return parts


def save_predictions(path: Path, parts: dict, raw_fn, cal_fn=None) -> None:
    """One row per request: identifiers, labels and the model's raw and calibrated probability (used by plots.py)."""
    frames = []
    for name, df in parts.items():
        if not len(df):
            continue
        raw = raw_fn(df)
        frames.append(df[KEEP].assign(part=name, p_raw=raw, p=cal_fn(raw) if cal_fn else raw))
    pd.concat(frames).to_csv(path, index=False)


def latency(model_dir: Path, df: pd.DataFrame, n: int = 300) -> dict:
    """Time to score one request at a time (as in live use) and a batch of 1,000."""
    det = XGBDetector(model_dir)
    rows = df.head(n)
    times = []
    for i in range(len(rows)):
        t = time.perf_counter(); det.predict(rows.iloc[[i]]); times.append((time.perf_counter() - t) * 1000)
    batch = df.head(1000)
    t = time.perf_counter(); det.predict(batch); bt = (time.perf_counter() - t) * 1000
    return {"single_request_ms_median": round(float(np.median(times)), 3),
            "single_request_ms_p95": round(float(np.percentile(times, 95)), 3),
            "batch_1000_ms_per_request": round(bt / max(len(batch), 1), 4)}


def _f(x, nd=3):
    return "n/a" if x is None else f"{x:.{nd}f}"


def _ci(c):
    return "" if not c else f" ({c[0]:.3f}-{c[1]:.3f})"


def _importance(model_dir: Path, top: int = 12) -> list[tuple[str, float]]:
    cols = json.loads((model_dir / "feature_order.json").read_text())
    b = xgb.Booster(); b.load_model(model_dir / "model.json")
    gain = b.get_score(importance_type="gain")
    tot = sum(gain.values()) or 1.0
    named = {cols[int(k[1:])] if k.startswith("f") and k[1:].isdigit() else k: v / tot for k, v in gain.items()}
    return sorted(named.items(), key=lambda kv: -kv[1])[:top]


def report_md(s: dict) -> str:
    L = [f"# Phase 4A: XGBoost known-attack classifier: results (`{s.get('version', '')}`)", "",
         f"Dataset `{s['dataset']}`; alert threshold aims for a {s['target_fpr']:.0%} false-alarm rate on validation data.",
         "Numbers in brackets are 95% intervals (resampling whole runs).", "",
         "## Binary models on `test` (known attack families)", "",
         "| Model | PR-AUC | ROC-AUC | Recall | False-alarm rate | Precision |", "|---|---|---|---|---|---|"]
    for name, r in s["binary_rows"].items():
        t = r["test"]
        L.append(f"| {name} | {_f(t['pr_auc'])}{_ci(r.get('ci', {}).get('pr_auc'))} | {_f(t['roc_auc'])} | "
                 f"{_f(t['recall'])}{_ci(r.get('ci', {}).get('recall'))} | {_f(t['false_alarm_rate'])} | {_f(t['precision'])} |")
    L += ["", "## Beyond the known families", "",
          "| Model | Unseen families: recall | Fault set: recall on successful violations | Fault set: false-alarm rate |",
          "|---|---|---|---|"]
    for name, r in s["binary_rows"].items():
        L.append(f"| {name} | {_f(r.get('unseen_recall'))} | {_f(r.get('faults_succ_recall'))} | {_f(r.get('faults_far'))} |")
    L += ["", "Successful breaches (fault set) return status 200 and an \"allowed\" decision, so to the learned models they "
          "look much like normal traffic. Low recall there is expected; Phase 4C's context rules are designed for this case."]
    if s.get("cross"):
        c = s["cross"]
        L += ["", f"## Cross-batch: trained on `{c['trained_on']}`, tested on all of `{c['tested_on']}`", "",
              "| PR-AUC | ROC-AUC | Recall | False-alarm rate |", "|---|---|---|---|",
              f"| {_f(c['pr_auc'])}{_ci(c['ci'].get('pr_auc'))} | {_f(c['roc_auc'])} | {_f(c['recall'])}{_ci(c['ci'].get('recall'))} | "
              f"{_f(c['false_alarm_rate'])} |",
              "", f"Same model on its own `{c['trained_on']}` test split: PR-AUC {_f(c['own_test_pr_auc'])}. "
              "A large drop on the other batch would mean the model learned batch-specific habits."]
    a = s["ablation"]
    L += ["", "## Ablation (shortcut check)", "",
          f"Main model retrained without: {', '.join('`'+x+'`' for x in a['dropped'])}.", "",
          "| | PR-AUC on test | Recall on test |", "|---|---|---|",
          f"| All features | {_f(a['full_pr_auc'])} | {_f(a['full_recall'])} |",
          f"| Without them | {_f(a['ablation_pr_auc'])} | {_f(a['ablation_recall'])} |", "",
          "A small drop means the model does not depend on those features alone."]
    if s.get("operating_points"):
        cols = list(s["operating_points"][0].keys())
        L += ["", "## Operating points of the main model", "",
              "Each threshold is chosen on validation data (`val_cal`) and then applied unchanged to the test data. "
              "FAR = false-alarm rate. The saved model uses the 1% rule; the others show the trade-off.", "",
              "| " + " | ".join(cols) + " |", "|" + "---|" * len(cols)]
        L += ["| " + " | ".join(str(r[c]) for c in cols) + " |" for r in s["operating_points"]]
        n = s.get("test_non_malicious_requests")
        if n:
            L += ["", f"For scale: the test split has {n:,} non-malicious requests, so a 1% false-alarm rate means about "
                  f"{round(n * 0.01):,} false alerts on it."]
    mc = s["multiclass"]
    L += ["", "## Multiclass model on `test`", "", f"Macro-F1: {_f(mc['macro_f1'])}", "",
          "| Class | Precision | Recall | F1 | Support |", "|---|---|---|---|---|"]
    for c in CLASSES:
        r = mc["per_class"][c]
        L.append(f"| {c} | {_f(r['precision'])} | {_f(r['recall'])} | {_f(r['f1'])} | {r['support']} |")
    if mc.get("unseen"):
        L += ["", f"Unseen families: {_f(mc['unseen']['flagged_as_any_attack_class'])} of their malicious requests are "
              f"put in some attack class ({_f(mc['unseen']['exact_class'])} in the exact class)."]
    L += ["", "## Main model (`binary_pre`): detection per family on `test`", "",
          "| Family | Requests | Flagged (malicious requests) | Flagged (non-malicious requests) |", "|---|---|---|---|"]
    for r in s["per_family"]:
        L.append(f"| {r['family']} | {r['requests']} | {_f(r['flagged_malicious'])} | {_f(r['flagged_non_malicious'])} |")
    L += ["", "## Main model: most important features (share of total gain)", "", "| Feature | Gain share |", "|---|---|"]
    L += [f"| `{k}` | {v:.3f} |" for k, v in s["importance"]]
    lt = s.get("latency", {})
    L += ["", f"Speed of the main model: {lt.get('single_request_ms_median')} ms per request one at a time (median; "
          f"95th percentile {lt.get('single_request_ms_p95')} ms), {lt.get('batch_1000_ms_per_request')} ms per request in a batch of 1,000."]
    L += ["", f"Calibration: Brier score on test {_f(s['brier'], 4)} (lower is better; 0 = perfect).",
          "", f"Total time: {s['seconds']:.0f} s.", ""]
    return "\n".join(L)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True, help="the dataset for the final models, e.g. datasets/v1.1")
    ap.add_argument("--cross-train", help="dataset for the cross-batch model, e.g. datasets/v1.0")
    ap.add_argument("--cross-test", help="dataset it is tested on, e.g. datasets/v2.0")
    ap.add_argument("--trials", type=int, default=25)
    ap.add_argument("--target-fpr", type=float, default=0.01)
    ap.add_argument("--bootstrap", type=int, default=1000)
    ap.add_argument("--out", help="result folder (default: next free security_pipeline/artifacts/xgboost_vN)")
    a = ap.parse_args()
    t0 = time.time()
    out = Path(a.out) if a.out else versioning.next_dir("xgboost")
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} already contains results; choose another --out or leave it out for the next free number")
    (out / "metrics").mkdir(parents=True, exist_ok=True)
    print(f"results -> {out}   (version {versioning.label(out)})")
    step = lambda msg: print(f"[{time.time() - t0:6.0f}s] {msg}", flush=True)

    ds = load_dataset(a.dataset)
    step(f"dataset {ds.name}: " + ", ".join(f"{k} {len(ds.part(k))}" for k in ("train", "val_fit", "val_cal", "test", "test_unseen"))
         + (f", faults {len(ds.faults)}" if ds.faults is not None else ", no fault set"))

    step(f"1/7 tuning ({a.trials} trials)")
    best = tune(a.dataset, "pre", a.trials)
    (out / "best_params.json").write_text(json.dumps(best, indent=1))
    params = best["params"]

    step("2/7 final models: binary_pre, binary_post, multiclass_pre")
    for name, task, fs in (("binary_pre", "binary", "pre"), ("binary_post", "binary", "post"), ("multiclass_pre", "multiclass", "pre")):
        meta = train_and_save(ds, out / name, task, fs, (), params, a.target_fpr)
        step(f"   {name}: {meta['best_iteration'] + 1} trees, {meta['train_seconds']} s")

    step("3/7 ablation model")
    train_and_save(ds, out / "binary_pre_ablation", "binary", "pre", ABLATION_FEATURES, params, a.target_fpr)

    step("4/7 baselines: logistic regression, random forest")
    cols = feature_columns(ds.manifest, "pre")
    base_models = fit_baselines(ds, cols)
    base = baseline_report(base_models, ds, cols, a.target_fpr)
    (out / "metrics" / "baselines.json").write_text(json.dumps(base, indent=1))

    step("5/7 evaluating")
    reps = {}
    for name in ("binary_pre", "binary_post", "binary_pre_ablation"):
        reps[name] = binary_report(out / name, ds, None, a.bootstrap)
        (out / "metrics" / f"{name}.json").write_text(json.dumps(reps[name], indent=1))
    pdir = out / "predictions"; pdir.mkdir(exist_ok=True)
    cross_ds = load_dataset(a.cross_test) if a.cross_test else None
    for name in ("binary_pre", "binary_post", "binary_pre_ablation"):
        meta, mcols, mdl = load_model(out / name)
        cal = json.loads((out / name / "calibration.json").read_text())
        from .train import apply_calibration
        save_predictions(pdir / f"{name}.csv", _parts(ds),
                         lambda df, m=mdl, c=mcols: m.predict_proba(df[c].to_numpy(dtype=np.float32))[:, 1],
                         lambda r, c=cal: apply_calibration(c, r))
    for name, mdl in base_models.items():
        save_predictions(pdir / f"{name}.csv", _parts(ds),
                         lambda df, m=mdl: m.predict_proba(df[cols].to_numpy(dtype=np.float32))[:, 1])
    ops = operating_points(out)
    mc = multiclass_report(out / "multiclass_pre", ds)
    (out / "metrics" / "multiclass_pre.json").write_text(json.dumps(mc, indent=1))

    cross = None
    if a.cross_train and a.cross_test:
        step("6/7 cross-batch model (default parameters, so nothing from the other batch leaks in)")
        cds = load_dataset(a.cross_train)
        cdir = out / f"cross_{cds.name}"
        train_and_save(cds, cdir, "binary", "pre", (), None, a.target_fpr)
        crep = binary_report(cdir, cds, load_dataset(a.cross_test), a.bootstrap)
        (out / "metrics" / f"cross_{cds.name}.json").write_text(json.dumps(crep, indent=1))
        meta, ccols, cm = load_model(cdir)
        ccal = json.loads((cdir / "calibration.json").read_text())
        from .train import apply_calibration
        save_predictions(pdir / f"cross_{cds.name}.csv", _parts(cds, cross_ds),
                         lambda df: cm.predict_proba(df[ccols].to_numpy(dtype=np.float32))[:, 1],
                         lambda r: apply_calibration(ccal, r))
        cross = {"trained_on": cds.name, "tested_on": crep["cross"]["dataset"], **{k: crep["cross"][k] for k in
                 ("pr_auc", "roc_auc", "recall", "false_alarm_rate", "ci95")}, "own_test_pr_auc": crep["test"]["pr_auc"]}
        cross["ci"] = cross.pop("ci95")
    else:
        step("6/7 cross-batch test skipped (give --cross-train and --cross-test)")

    step("7/7 report")
    rows = {}
    for name, r in base.items():
        rows[name.replace("_", " ")] = {"test": r["test"], "unseen_recall": r.get("test_unseen", {}).get("recall"),
                                        "faults_succ_recall": r.get("faults", {}).get("recall_on_successful_violations"),
                                        "faults_far": r.get("faults", {}).get("false_alarm_rate")}
    for name, label in (("binary_pre", "XGBoost, before response (main)"), ("binary_post", "XGBoost, after response")):
        r = reps[name]
        rows[label] = {"test": r["test"], "ci": r["test"]["ci95"], "unseen_recall": r.get("test_unseen", {}).get("recall"),
                       "faults_succ_recall": r.get("faults", {}).get("recall_on_successful_violations"),
                       "faults_far": r.get("faults", {}).get("false_alarm_rate")}
    summary = {"version": versioning.label(out),
        "dataset": ds.name, "target_fpr": a.target_fpr, "binary_rows": rows, "cross": cross,
        "ablation": {"dropped": list(ABLATION_FEATURES), "full_pr_auc": reps["binary_pre"]["test"]["pr_auc"],
                     "full_recall": reps["binary_pre"]["test"]["recall"],
                     "ablation_pr_auc": reps["binary_pre_ablation"]["test"]["pr_auc"],
                     "ablation_recall": reps["binary_pre_ablation"]["test"]["recall"]},
        "multiclass": {**mc["test"], "unseen": mc.get("test_unseen")},
        "per_family": reps["binary_pre"]["test"]["per_family"],
        "importance": _importance(out / "binary_pre"), "brier": reps["binary_pre"]["test"]["brier"],
        "latency": latency(out / "binary_pre", ds.part("test")),
        "operating_points": operating_points_table(ops).to_dict(orient="records"),
        "test_non_malicious_requests": ops["test_non_malicious_requests"],
        "seconds": time.time() - t0,
    }
    (out / "summary.json").write_text(json.dumps(summary, indent=1, default=str))
    (out / "REPORT.md").write_text(report_md(summary))
    from .plots import make_all
    figs = make_all(out)
    step(f"figures and tables: {len(figs)} files in {out / 'figures'} and {out / 'tables'}")
    step(f"done -> {out / 'REPORT.md'}")
    t = reps["binary_pre"]["test"]
    print(f"\nMAIN MODEL (binary_pre) on test: PR-AUC {_f(t['pr_auc'])}  recall {_f(t['recall'])}  "
          f"false-alarm rate {_f(t['false_alarm_rate'])}")


if __name__ == "__main__":
    main()
