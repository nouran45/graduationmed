"""
Phase 4A figures and tables for the report and a research paper.

    python -m security_pipeline.models.xgboost.plots --out security_pipeline/artifacts/xgboost

Reads what run_all.py wrote (predictions/, metrics/, summary.json) and writes:
    figures/*.pdf (vector, for LaTeX) and figures/*.png (300 dpi, for Word or slides)
    tables/*.csv and tables/*.tex (LaTeX booktabs)

Every figure is computed from the saved per-request predictions, so it can be redrawn without retraining.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from sklearn.metrics import average_precision_score, precision_recall_curve, roc_auc_score, roc_curve  # noqa: E402

from .feature_config import CLASSES  # noqa: E402

# Okabe-Ito palette: distinguishable with colour-vision deficiency and in greyscale print
C = {"blue": "#0072B2", "orange": "#E69F00", "green": "#009E73", "red": "#D55E00", "purple": "#CC79A7",
     "sky": "#56B4E9", "grey": "#7F7F7F", "black": "#000000"}
MODELS = [("logistic_regression", "Logistic regression", C["grey"], ":"),
          ("random_forest", "Random forest", C["sky"], "--"),
          ("binary_post", "XGBoost (after response)", C["orange"], "-."),
          ("binary_pre", "XGBoost (before response, main)", C["blue"], "-")]
CLASS_LABEL = {"normal": "Normal", "benign_operational_anomaly": "Benign anomaly",
               "authentication_abuse": "Auth. abuse", "unauthorized_access": "Unauth. access", "api_abuse": "API abuse"}

plt.rcParams.update({"font.size": 9, "axes.titlesize": 10, "axes.labelsize": 9, "legend.fontsize": 8,
                     "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 100,
                     "savefig.bbox": "tight", "pdf.fonttype": 42, "ps.fonttype": 42})


def _save(fig, d: Path, name: str, written: list) -> None:
    for ext in ("pdf", "png"):
        p = d / f"{name}.{ext}"
        fig.savefig(p, dpi=300)
        written.append(p)
    plt.close(fig)


def _pred(out: Path, name: str) -> pd.DataFrame | None:
    p = out / "predictions" / f"{name}.csv"
    return pd.read_csv(p, low_memory=False) if p.exists() else None


def _thr(out: Path) -> float:
    return json.loads((out / "binary_pre" / "threshold.json").read_text())["alert_threshold"]


# ---------------------------------------------------------------- figures
def fig_pr_roc(out, d, w):
    fig1, ax1 = plt.subplots(figsize=(4.2, 3.4))
    fig2, ax2 = plt.subplots(figsize=(4.2, 3.4))
    prev = None
    for key, label, col, ls in MODELS:
        df = _pred(out, key)
        if df is None:
            continue
        t = df[df.part == "test"]
        y, p = t.label_binary.to_numpy(), t.p.to_numpy()
        prev = y.mean()
        pr, rc, _ = precision_recall_curve(y, p)
        ax1.plot(rc, pr, color=col, ls=ls, lw=1.6, label=f"{label} (AP {average_precision_score(y, p):.3f})")
        fpr, tpr, _ = roc_curve(y, p)
        ax2.plot(np.maximum(fpr, 1e-4), tpr, color=col, ls=ls, lw=1.6, label=f"{label} (AUC {roc_auc_score(y, p):.3f})")
    if prev is not None:
        ax1.axhline(prev, color=C["black"], lw=0.8, ls=(0, (1, 3)), label=f"Chance (prevalence {prev:.2f})")
    ax1.set(xlabel="Recall", ylabel="Precision", xlim=(0, 1.01), ylim=(0, 1.02), title="Precision-recall, test split")
    ax1.legend(loc="lower left", frameon=False)
    main = _pred(out, "binary_pre")
    if main is not None:
        t = main[main.part == "test"]; thr = _thr(out)
        fp = ((t.p >= thr) & (t.label_binary == 0)).sum() / max((t.label_binary == 0).sum(), 1)
        tp = ((t.p >= thr) & (t.label_binary == 1)).sum() / max((t.label_binary == 1).sum(), 1)
        ax2.plot(max(fp, 1e-4), tp, "o", color=C["red"], ms=6, label=f"Operating point (FPR {fp:.3f}, TPR {tp:.3f})")
    ax2.set_xscale("log")
    ax2.set(xlabel="False-alarm rate (log scale)", ylabel="Detection rate (recall)", xlim=(1e-4, 1), ylim=(0, 1.02),
            title="ROC, test split")
    ax2.legend(loc="lower right", frameon=False)
    _save(fig1, d, "fig01_precision_recall", w)
    _save(fig2, d, "fig02_roc", w)


def fig_generalisation_pr(out, d, w):
    main = _pred(out, "binary_pre")
    if main is None:
        return
    fig, ax = plt.subplots(figsize=(4.2, 3.4))
    neg = main[(main.part == "test") & (main.label_binary == 0)]
    sets = [("Test (known families)", main[main.part == "test"], C["blue"], "-"),
            ("Unseen families vs test normal", pd.concat([main[(main.part == "test_unseen") & (main.label_binary == 1)], neg]), C["purple"], "--"),
            ("Fault set (successful breaches)", main[main.part == "faults"], C["red"], "-.")]
    cross = next(iter(sorted((out / "predictions").glob("cross_*.csv"))), None)
    if cross is not None:
        cdf = pd.read_csv(cross, low_memory=False)
        sets.insert(1, (f"Other batch ({cross.stem.replace('cross_', 'trained on ')})", cdf[cdf.part == "cross"], C["green"], ":"))
    for label, df, col, ls in sets:
        if len(df) and df.label_binary.nunique() == 2:
            pr, rc, _ = precision_recall_curve(df.label_binary, df.p)
            ax.plot(rc, pr, color=col, ls=ls, lw=1.6, label=f"{label} (AP {average_precision_score(df.label_binary, df.p):.3f})")
    ax.set(xlabel="Recall", ylabel="Precision", xlim=(0, 1.01), ylim=(0, 1.02), title="Main model beyond the test split")
    ax.legend(loc="lower left", frameon=False)
    _save(fig, d, "fig03_generalisation_pr", w)


def fig_reliability(out, d, w):
    main = _pred(out, "binary_pre")
    if main is None:
        return
    t = main[main.part == "test"]
    fig, (ax, axh) = plt.subplots(2, 1, figsize=(4.2, 4.4), gridspec_kw={"height_ratios": [3, 1]}, sharex=True)
    edges = np.linspace(0, 1, 11)
    for col_name, label, col, mk in (("p_raw", "Before calibration", C["grey"], "s"), ("p", "After calibration (Platt scaling)", C["blue"], "o")):
        p = t[col_name].to_numpy(); y = t.label_binary.to_numpy()
        idx = np.clip(np.digitize(p, edges[1:-1]), 0, 9)
        xs = [p[idx == b].mean() for b in range(10) if (idx == b).sum() >= 10]
        ys = [y[idx == b].mean() for b in range(10) if (idx == b).sum() >= 10]
        ax.plot(xs, ys, marker=mk, color=col, lw=1.4, ms=4, label=label)
    ax.plot([0, 1], [0, 1], color=C["black"], lw=0.8, ls=(0, (1, 3)), label="Perfect calibration")
    ax.set(ylabel="Observed share malicious", ylim=(0, 1.02), title="Reliability diagram, main model, test split")
    ax.legend(loc="upper left", frameon=False)
    axh.hist(t.p, bins=edges, color=C["blue"], alpha=0.8)
    axh.set_yscale("log"); axh.set(xlabel="Predicted probability (calibrated)", ylabel="Requests")
    _save(fig, d, "fig04_reliability", w)


def fig_scores_threshold(out, d, w):
    main = _pred(out, "binary_pre")
    if main is None:
        return
    t = main[main.part == "test"]; thr = _thr(out)
    fig, ax = plt.subplots(figsize=(4.6, 3.2))
    bins = np.linspace(0, 1, 41)
    groups = [("Normal", t[t.label_class == "normal"], C["green"]),
              ("Benign anomaly", t[t.label_class == "benign_operational_anomaly"], C["orange"]),
              ("Malicious", t[t.label_binary == 1], C["red"])]
    for label, g, col in groups:
        ax.hist(g.p, bins=bins, histtype="step", lw=1.6, color=col, label=f"{label} (n={len(g)})")
    ax.axvline(thr, color=C["black"], lw=1, ls="--", label=f"Alert threshold {thr:.3f}")
    ax.set_yscale("log"); ax.set(xlabel="Predicted probability of attack", ylabel="Requests (log scale)",
                                 title="Score distribution by class, test split")
    ax.legend(frameon=False, loc="upper center")
    _save(fig, d, "fig05_score_distribution", w)

    fig, ax = plt.subplots(figsize=(4.6, 3.2))
    ths = np.linspace(0, 1, 201)
    y = t.label_binary.to_numpy(); p = t.p.to_numpy()
    rec = [((p >= h) & (y == 1)).sum() / max((y == 1).sum(), 1) for h in ths]
    far = [((p >= h) & (y == 0)).sum() / max((y == 0).sum(), 1) for h in ths]
    prc = [((p >= h) & (y == 1)).sum() / max((p >= h).sum(), 1) for h in ths]
    ax.plot(ths, rec, color=C["blue"], lw=1.6, label="Recall (detection rate)")
    ax.plot(ths, prc, color=C["green"], lw=1.6, ls="-.", label="Precision")
    ax.plot(ths, far, color=C["red"], lw=1.6, ls="--", label="False-alarm rate")
    ax.axvline(thr, color=C["black"], lw=1, ls=":", label="Chosen threshold (on validation)")
    ax.set(xlabel="Alert threshold", ylabel="Rate", ylim=(0, 1.02), title="Threshold trade-off, test split")
    ax.legend(frameon=False, loc="center right")
    _save(fig, d, "fig06_threshold_tradeoff", w)


def fig_confusion(out, d, w):
    p = out / "metrics" / "multiclass_pre.json"
    if not p.exists():
        return
    cm = np.array(json.loads(p.read_text())["test"]["confusion_matrix"]["rows_true_cols_pred"], dtype=float)
    norm = cm / np.maximum(cm.sum(1, keepdims=True), 1)
    fig, ax = plt.subplots(figsize=(4.6, 3.9))
    im = ax.imshow(norm, cmap="Blues", vmin=0, vmax=1)
    labels = [CLASS_LABEL[c] for c in CLASSES]
    ax.set_xticks(range(5), labels, rotation=35, ha="right"); ax.set_yticks(range(5), labels)
    for i in range(5):
        for j in range(5):
            ax.text(j, i, f"{norm[i, j]:.2f}\n({int(cm[i, j])})", ha="center", va="center", fontsize=7,
                    color="white" if norm[i, j] > 0.55 else "black")
    ax.set(xlabel="Predicted class", ylabel="True class", title="Multiclass confusion matrix, test split")
    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04, label="Share of true class")
    _save(fig, d, "fig07_confusion_matrix", w)


def fig_importance(out, d, w):
    s = json.loads((out / "summary.json").read_text())
    imp = s.get("importance") or []
    if not imp:
        return
    names = [k for k, _ in imp][::-1]; vals = [v for _, v in imp][::-1]
    fig, ax = plt.subplots(figsize=(4.6, 0.25 * len(names) + 0.8))
    ax.barh(names, vals, color=C["blue"])
    ax.set(xlabel="Share of total gain", title="Most important features, main model")
    ax.tick_params(axis="y", labelsize=7)
    _save(fig, d, "fig08_feature_importance", w)


def fig_families(out, d, w):
    main = _pred(out, "binary_pre")
    if main is None:
        return
    thr = _thr(out)
    rows = []
    for part, tag in (("test", "known"), ("test_unseen", "held out")):
        g = main[(main.part == part) & (main.label_binary == 1)]
        for fam, x in g.groupby("family"):
            rows.append((fam, tag, (x.p >= thr).mean(), len(x)))
    f = main[(main.part == "faults") & (main.violation_succeeded == 1)]
    for fam, x in f.groupby("family"):
        rows.append((fam + " (succeeded)", "fault set", (x.p >= thr).mean(), len(x)))
    if not rows:
        return
    rows.sort(key=lambda r: ({"known": 0, "held out": 1, "fault set": 2}[r[1]], r[0]))
    col = {"known": C["blue"], "held out": C["purple"], "fault set": C["red"]}
    fig, ax = plt.subplots(figsize=(4.8, 0.26 * len(rows) + 0.9))
    y = np.arange(len(rows))[::-1]
    ax.barh(y, [r[2] for r in rows], color=[col[r[1]] for r in rows])
    ax.set_yticks(y, [f"{r[0]}  (n={r[3]})" for r in rows], fontsize=7)
    ax.set(xlim=(0, 1), xlabel="Share of malicious requests flagged", title="Detection per attack family, main model")
    from matplotlib.patches import Patch
    ax.legend(handles=[Patch(color=v, label=k) for k, v in col.items()], frameon=False, loc="lower right")
    _save(fig, d, "fig09_detection_per_family", w)

    t = main[(main.part == "test") & (main.label_binary == 0)]
    fa = sorted(((fam, (x.p >= thr).mean(), len(x)) for fam, x in t.groupby("family")), key=lambda r: r[0])
    fig, ax = plt.subplots(figsize=(4.8, 0.26 * len(fa) + 0.9))
    y = np.arange(len(fa))[::-1]
    ax.barh(y, [r[1] for r in fa], color=[C["orange"] if r[0].startswith("B-") else C["green"] for r in fa])
    ax.set_yticks(y, [f"{r[0]}  (n={r[2]})" for r in fa], fontsize=7)
    ax.set(xlabel="Share of non-malicious requests flagged (false alarms)", title="False alarms per scenario, test split")
    _save(fig, d, "fig10_false_alarms_per_scenario", w)


def fig_generalisation_bars(out, d, w):
    rows = generalisation_rows(out)
    if not rows:
        return
    fig, ax = plt.subplots(figsize=(5.2, 3.2))
    x = np.arange(len(rows)); width = 0.38
    for k, (metric, col, off) in enumerate((("pr_auc", C["blue"], -width / 2), ("recall", C["red"], width / 2))):
        vals = [r[metric] if r[metric] is not None else np.nan for r in rows]
        err = [[(r[metric] - r[f"{metric}_ci"][0]) if r.get(f"{metric}_ci") else 0 for r in rows],
               [(r[f"{metric}_ci"][1] - r[metric]) if r.get(f"{metric}_ci") else 0 for r in rows]]
        has = [bool(r.get(f"{metric}_ci")) for r in rows]
        ax.bar(x + off, vals, width, color=col, label="PR-AUC" if metric == "pr_auc" else "Recall at threshold")
        xe = (x + off)[has]
        if len(xe):
            ax.errorbar(xe, np.asarray(vals)[has], yerr=np.asarray(err)[:, has], fmt="none", ecolor="black", capsize=2, lw=0.8)
    ax.set_xticks(x, [r["setting"] for r in rows], rotation=20, ha="right", fontsize=7)
    ax.set(ylim=(0, 1.05), ylabel="Score", title="Main model: known, other batch, unseen, breaches, ablation")
    ax.legend(frameon=False, loc="upper center", bbox_to_anchor=(0.5, -0.28), ncol=2)
    ax.text(0.0, -0.42, "Error bars: 95% run-level bootstrap intervals (where available).", transform=ax.transAxes, fontsize=7)
    _save(fig, d, "fig11_generalisation_summary", w)


def fig_operating_points(out, d, w):
    p = out / "metrics" / "operating_points.json"
    if not p.exists():
        return
    rows = [r for r in json.loads(p.read_text())["operating_points"] if "test" in r]
    fig, ax = plt.subplots(figsize=(4.6, 3.4))
    main = _pred(out, "binary_pre")
    if main is not None:
        t = main[main.part == "test"]
        fpr, tpr, _ = roc_curve(t.label_binary, t.p)
        ax.plot(np.maximum(fpr, 1e-4), tpr, color=C["grey"], lw=1, label="All thresholds (test)")
    style = {"FAR 0.1%": ("o", "#003f5c"), "FAR 0.5%": ("o", C["blue"]), "FAR 1%": ("D", C["red"]),
             "FAR 2%": ("o", C["sky"]), "FAR 5%": ("o", C["purple"]), "F1-optimal": ("s", C["green"]),
             "0.5 (naive)": ("^", C["orange"])}
    recalls = []
    for r in rows:
        mk, col = style.get(r["rule"], ("o", C["black"]))
        x, y = max(r["test"]["false_alarm_rate"] or 0, 1e-4), r["test"]["recall"] or 0
        recalls.append(y)
        ax.plot(x, y, mk, color=col, ms=7 if r["rule"] == "FAR 1%" else 6, ls="none",
                label=f"{r['rule']} (thr {r['threshold']:.3f})")
    ax.set_xscale("log")
    lo = max(0.0, min(recalls) - 0.1) if recalls else 0.0
    ax.set(xlabel="False-alarm rate on test (log scale)", ylabel="Recall on test", xlim=(1e-4, 1), ylim=(lo, 1.01),
           title="Operating points chosen on validation")
    ax.legend(frameon=False, loc="lower right", fontsize=7)
    _save(fig, d, "fig12_operating_points", w)


# ---------------------------------------------------------------- tables
def generalisation_rows(out: Path) -> list[dict]:
    m = out / "metrics"
    rows = []
    if (m / "binary_pre.json").exists():
        r = json.loads((m / "binary_pre.json").read_text())
        rows.append({"setting": "Test (known)", "pr_auc": r["test"]["pr_auc"], "recall": r["test"]["recall"],
                     "false_alarm_rate": r["test"]["false_alarm_rate"], "pr_auc_ci": r["test"]["ci95"]["pr_auc"],
                     "recall_ci": r["test"]["ci95"]["recall"]})
        cr = next(iter(sorted(m.glob("cross_*.json"))), None)
        if cr:
            c = json.loads(cr.read_text())["cross"]
            rows.append({"setting": f"Other batch ({c['dataset']})", "pr_auc": c["pr_auc"], "recall": c["recall"],
                         "false_alarm_rate": c["false_alarm_rate"], "pr_auc_ci": c["ci95"]["pr_auc"], "recall_ci": c["ci95"]["recall"]})
        if "test_unseen" in r:
            u = r["test_unseen"]
            rows.append({"setting": "Unseen families", "pr_auc": u["vs_test_non_malicious"]["pr_auc"], "recall": u["recall"],
                         "false_alarm_rate": None, "pr_auc_ci": u["ci95"]["pr_auc"], "recall_ci": None})
        if "faults" in r:
            f = r["faults"]
            rows.append({"setting": "Successful breaches", "pr_auc": f["pr_auc"], "recall": f["recall_on_successful_violations"],
                         "false_alarm_rate": f["false_alarm_rate"]})
    if (m / "binary_pre_ablation.json").exists():
        a = json.loads((m / "binary_pre_ablation.json").read_text())
        rows.append({"setting": "Ablation (test)", "pr_auc": a["test"]["pr_auc"], "recall": a["test"]["recall"],
                     "false_alarm_rate": a["test"]["false_alarm_rate"], "pr_auc_ci": a["test"]["ci95"]["pr_auc"],
                     "recall_ci": a["test"]["ci95"]["recall"]})
    return rows


def _tex(df: pd.DataFrame, caption: str, label: str) -> str:
    cols = "l" + "r" * (len(df.columns) - 1)
    esc = lambda s: str(s).replace("_", r"\_").replace("%", r"\%").replace("&", r"\&")
    lines = [r"\begin{table}[t]", r"\centering", rf"\caption{{{esc(caption)}}}", rf"\label{{{label}}}", r"\small",
             rf"\begin{{tabular}}{{{cols}}}", r"\toprule", " & ".join(esc(c) for c in df.columns) + r" \\", r"\midrule"]
    lines += [" & ".join(esc(v) for v in row) + r" \\" for row in df.astype(str).itertuples(index=False)]
    lines += [r"\bottomrule", r"\end{tabular}", r"\end{table}", ""]
    return "\n".join(lines)


def _fmt(x, ci=None):
    if x is None or (isinstance(x, float) and np.isnan(x)):
        return "n/a"
    return f"{x:.3f}" + (f" [{ci[0]:.3f}, {ci[1]:.3f}]" if ci else "")


def write_tables(out: Path, written: list) -> None:
    d = out / "tables"; d.mkdir(exist_ok=True)
    m = out / "metrics"
    base = json.loads((m / "baselines.json").read_text()) if (m / "baselines.json").exists() else {}
    rows = []
    for key, label in (("logistic_regression", "Logistic regression"), ("random_forest", "Random forest")):
        if key in base:
            t = base[key]["test"]
            rows.append([label, _fmt(t["pr_auc"]), _fmt(t["roc_auc"]), _fmt(t["recall"]), _fmt(t["false_alarm_rate"]),
                         _fmt(t["precision"]), _fmt(t["f1"]), _fmt(t["mcc"]), _fmt(t["brier"])])
    for key, label in (("binary_post", "XGBoost, after response"), ("binary_pre", "XGBoost, before response (main)")):
        if (m / f"{key}.json").exists():
            t = json.loads((m / f"{key}.json").read_text())["test"]
            rows.append([label, _fmt(t["pr_auc"], t["ci95"]["pr_auc"]), _fmt(t["roc_auc"]), _fmt(t["recall"], t["ci95"]["recall"]),
                         _fmt(t["false_alarm_rate"]), _fmt(t["precision"]), _fmt(t["f1"]), _fmt(t["mcc"]), _fmt(t["brier"])])
    tables = {"table1_model_comparison": (pd.DataFrame(rows, columns=["Model", "PR-AUC", "ROC-AUC", "Recall", "FAR",
                                                                      "Precision", "F1", "MCC", "Brier"]),
                                          "Binary detection on the test split (95% run-level bootstrap intervals in brackets).")}
    g = generalisation_rows(out)
    if g:
        tables["table2_generalisation"] = (pd.DataFrame([[r["setting"], _fmt(r["pr_auc"], r.get("pr_auc_ci")),
                                                          _fmt(r["recall"], r.get("recall_ci")), _fmt(r["false_alarm_rate"])] for r in g],
                                                        columns=["Setting", "PR-AUC", "Recall", "FAR"]),
                                           "Main model beyond the test split.")
    if (m / "multiclass_pre.json").exists():
        mc = json.loads((m / "multiclass_pre.json").read_text())["test"]
        tables["table3_multiclass"] = (pd.DataFrame([[CLASS_LABEL[c], _fmt(v["precision"]), _fmt(v["recall"]), _fmt(v["f1"]), v["support"]]
                                                     for c, v in mc["per_class"].items()]
                                                    + [["Macro average", "", "", _fmt(mc["macro_f1"]), ""]],
                                                    columns=["Class", "Precision", "Recall", "F1", "Support"]),
                                       "Multiclass classification on the test split.")
    if (m / "binary_pre.json").exists():
        r = json.loads((m / "binary_pre.json").read_text())
        fam = [[x["family"], x["requests"], _fmt(x["flagged_malicious"]), _fmt(x["flagged_non_malicious"])] for x in r["test"]["per_family"]]
        fam += [[x["family"] + " (held out)", x["requests"], _fmt(x["flagged_malicious"]), _fmt(x["flagged_non_malicious"])]
                for x in r.get("test_unseen", {}).get("per_family", [])]
        tables["table4_per_family"] = (pd.DataFrame(fam, columns=["Scenario", "Requests", "Flagged (malicious)", "Flagged (non-malicious)"]),
                                       "Share of requests flagged per scenario, main model.")
    if (m / "operating_points.json").exists():
        from .operating_points import table as op_table
        tables["table5_operating_points"] = (op_table(json.loads((m / "operating_points.json").read_text())),
                                             "Main model at different alert thresholds, each chosen on validation data.")
    for name, (df, cap) in tables.items():
        df.to_csv(d / f"{name}.csv", index=False)
        (d / f"{name}.tex").write_text(_tex(df, cap, "tab:" + name))
        written += [d / f"{name}.csv", d / f"{name}.tex"]


def make_all(out: str | Path) -> list[Path]:
    out = Path(out)
    d = out / "figures"; d.mkdir(exist_ok=True)
    written: list[Path] = []
    for fn in (fig_pr_roc, fig_generalisation_pr, fig_reliability, fig_scores_threshold, fig_confusion,
               fig_importance, fig_families, fig_generalisation_bars, fig_operating_points):
        try:
            fn(out, d, written)
        except Exception as exc:  # noqa: BLE001 - one broken figure must not stop the others
            print(f"  figure {fn.__name__} skipped: {exc.__class__.__name__}: {exc}")
    write_tables(out, written)
    return written


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default="security_pipeline/artifacts/xgboost")
    a = ap.parse_args()
    files = make_all(a.out)
    print(f"{len(files)} files written to {Path(a.out) / 'figures'} and {Path(a.out) / 'tables'}")


if __name__ == "__main__":
    main()
