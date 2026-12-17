"""
Phase 4B figures and tables for the report and a research paper.

    python -m security_pipeline.models.gru.plots --out security_pipeline/artifacts/gru

Reads what run_all.py wrote (predictions/, metrics/, summary.json) and writes figures/*.pdf + 300 dpi *.png and
tables/*.csv + *.tex (LaTeX booktabs). Same style and colours as Phase 4A.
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
from sklearn.metrics import average_precision_score, precision_recall_curve  # noqa: E402

from ..xgboost.plots import C, CLASS_LABEL, _fmt, _save, _tex  # noqa: E402  (same style as Phase 4A)

MODELS = [("transition", "Transition counts", C["grey"], ":"), ("lstm", "LSTM ensemble", C["orange"], "--"),
          ("gru_normal_only", "GRU, normal only", C["green"], "-."), ("gru", "GRU ensemble (main)", C["blue"], "-")]
CLASSES = ["normal", "benign_operational_anomaly", "authentication_abuse", "unauthorized_access", "api_abuse"]


def _pred(out: Path, name: str) -> pd.DataFrame | None:
    p = out / "predictions" / f"{name}.csv"
    return pd.read_csv(p, low_memory=False) if p.exists() else None


def _metrics(out: Path, name: str) -> dict:
    p = out / "metrics" / f"{name}.json"
    return json.loads(p.read_text()) if p.exists() else {}


def fig_training(out, d, w):
    fig, ax = plt.subplots(figsize=(4.6, 3.0))
    for key, lab, col, _ in [m for m in MODELS if m[0] in ("lstm", "gru")]:
        h = _metrics(out, key).get("history")
        if not h:
            continue
        ep = [x["epoch"] for x in h]
        ax.plot(ep, [x["train_loss"] for x in h], color=col, ls=":", lw=1.2, label=f"{lab}, training")
        ax.plot(ep, [x["val_fit_normal_loss"] for x in h], color=col, lw=1.6, label=f"{lab}, validation")
        best = _metrics(out, key)["training"]["members"][0]["best_epoch"]
        ax.axvline(best, color=col, lw=0.7, alpha=0.5)
    ax.set_xlabel("Epoch"); ax.set_ylabel("Next-event loss (nats)")
    ax.set_title("Training, first ensemble member (vertical line: kept epoch)")
    ax.legend(frameon=False)
    _save(fig, d, "fig01_training_curves", w)


def fig_pr(out, d, w):
    fig, axes = plt.subplots(1, 2, figsize=(7.2, 3.2))
    for key, lab, col, ls in MODELS:
        f = _pred(out, key)
        if f is None:
            continue
        test = f[f["part"] == "test"]
        p, r, _ = precision_recall_curve(test["label_binary"], test["score"])
        axes[0].plot(r, p, color=col, ls=ls, lw=1.6, label=f"{lab} ({average_precision_score(test['label_binary'], test['score']):.3f})")
        un = f[(f["part"] == "test_unseen") & (f["label_binary"] == 1)]
        if len(un):
            both = pd.concat([un, test[test["label_binary"] == 0]])
            p, r, _ = precision_recall_curve(both["label_binary"], both["score"])
            axes[1].plot(r, p, color=col, ls=ls, lw=1.6,
                         label=f"{lab} ({average_precision_score(both['label_binary'], both['score']):.3f})")
    for ax, t in zip(axes, ("Known families (test)", "Unseen families vs test normal")):
        ax.set_xlabel("Recall"); ax.set_ylabel("Precision"); ax.set_title(t)
        ax.set_xlim(0, 1.01); ax.set_ylim(0, 1.02); ax.legend(frameon=False, loc="lower left", title="PR-AUC")
    fig.tight_layout()
    _save(fig, d, "fig02_precision_recall", w)


def fig_scores(out, d, w):
    f = _pred(out, "gru")
    thr = _metrics(out, "gru").get("alert_threshold")
    test = f[f["part"].isin(["test", "test_unseen"])]
    fig, ax = plt.subplots(figsize=(5.6, 3.0))
    data = [test.loc[test["label_class"] == c, "score"].to_numpy() for c in CLASSES]
    cols = [C["green"], C["sky"], C["orange"], C["red"], C["purple"]]
    bp = ax.boxplot(data, vert=False, widths=0.55, patch_artist=True, showfliers=True,
                    flierprops={"markersize": 2, "alpha": 0.4})
    for patch, c in zip(bp["boxes"], cols):
        patch.set_facecolor(c); patch.set_alpha(0.6)
    ax.set_yticks(range(1, len(CLASSES) + 1), [f"{CLASS_LABEL[c]} ({len(x)})" for c, x in zip(CLASSES, data)])
    if thr is not None:
        ax.axvline(thr, color=C["black"], ls="--", lw=1, label=f"alert threshold {thr:.2f}")
        ax.legend(frameon=False, loc="lower right")
    ax.set_xlabel("GRU session score (highest running surprise, nats)")
    ax.set_title("Session scores by class (test and unseen families)")
    _save(fig, d, "fig03_score_distribution", w)


def fig_families(out, d, w):
    r = _metrics(out, "gru")
    rows = []
    for part, tag in (("test", ""), ("test_unseen", " (held out)"), ("faults", " (fault set)")):
        for x in (r.get(part) or {}).get("per_family", []):
            if x["flagged_malicious"] is not None:
                rows.append((x["family"] + tag, x["flagged_malicious"], part))
    if not rows:
        return
    fig, ax = plt.subplots(figsize=(5.0, 0.24 * len(rows) + 0.9))
    col = {"test": C["blue"], "test_unseen": C["orange"], "faults": C["red"]}
    y = np.arange(len(rows))
    ax.barh(y, [v for _, v, _ in rows], color=[col[p] for *_, p in rows])
    ax.set_yticks(y, [n for n, _, _ in rows]); ax.invert_yaxis()
    ax.set_xlim(0, 1); ax.set_xlabel("Share of malicious sessions flagged")
    ax.set_title("GRU detection per attack family")
    for yi, (_, v, _) in zip(y, rows):
        ax.text(min(v + 0.01, 0.93), yi, f"{v:.0%}", va="center", fontsize=7)
    _save(fig, d, "fig04_families", w)


def fig_delay(out, d, w):
    f = _pred(out, "gru")
    m = f[f["part"].isin(["test", "test_unseen"]) & (f["label_binary"] == 1) & f["delay_events"].notna()]
    if not len(m):
        return
    v = m["delay_events"].clip(-5, 20)
    fig, ax = plt.subplots(figsize=(4.6, 2.8))
    ax.hist(v, bins=np.arange(-5.5, 21.5, 1), color=C["blue"], alpha=0.85)
    ax.axvline(0, color=C["black"], lw=0.8)
    ax.set_xlabel("Events from the first malicious event to the alert (clipped to -5..20)")
    ax.set_ylabel("Detected sessions")
    ax.set_title(f"Detection delay (median {np.median(m['delay_events']):.0f} events)")
    _save(fig, d, "fig05_detection_delay", w)


def fig_vs_xgb(out, d, w):
    x = (_metrics(out, "xgb_comparison").get("models") or {}).get("gru")
    if not x:
        return
    rows = []
    for part, tag in (("test", ""), ("test_unseen", " (held out)"), ("faults", " (breaches)")):
        for r in (x.get(part) or {}).get("per_family", []):
            n = max(r["malicious_sessions"], 1)
            rows.append((r["family"] + tag, r["both"] / n, r["only_gru"] / n, r["only_xgb"] / n, r["neither"] / n))
    if not rows:
        return
    fig, ax = plt.subplots(figsize=(5.6, 0.24 * len(rows) + 1.1))
    y = np.arange(len(rows)); left = np.zeros(len(rows))
    for i, (lab, col) in enumerate((("Both", C["green"]), ("Only GRU", C["blue"]), ("Only XGBoost", C["orange"]),
                                    ("Neither", C["grey"]))):
        v = np.array([r[i + 1] for r in rows])
        ax.barh(y, v, left=left, color=col, label=lab)
        left += v
    ax.set_yticks(y, [r[0] for r in rows]); ax.invert_yaxis(); ax.set_xlim(0, 1)
    ax.set_xlabel("Share of malicious sessions")
    ax.set_title("Which model catches each attack session")
    ax.legend(frameon=False, ncol=4, loc="upper center", bbox_to_anchor=(0.5, -0.12 - 0.6 / len(rows)))
    _save(fig, d, "fig06_gru_vs_xgboost", w)


def fig_timelines(out, d, w):
    ex = _metrics(out, "examples")
    thr = _metrics(out, "gru").get("alert_threshold")
    if not ex:
        return
    fig, axes = plt.subplots(len(ex), 1, figsize=(6.6, 1.9 * len(ex)), sharex=False)
    axes = np.atleast_1d(axes)
    for ax, e in zip(axes, ex):
        n = len(e["surprise"]); t = np.arange(n)
        mal = np.array([c in (2, 3, 4) for c in e["step_labels"]])
        ax.bar(t, e["surprise"], color=np.where(mal, C["red"], C["sky"]), width=0.8, label="event surprise")
        ax.plot(t, e["running"], color=C["blue"], lw=1.6, label="running score")
        if thr is not None:
            ax.axhline(thr, color=C["black"], ls="--", lw=0.9, label="threshold")
        ax.set_title(f"{e['kind']}: {e['family']} ({n} events; red bars = malicious events)", fontsize=9)
        ax.set_ylabel("nats")
    axes[0].legend(frameon=False, ncol=3, fontsize=7, loc="upper right")
    axes[-1].set_xlabel("Event number in the session")
    fig.tight_layout()
    _save(fig, d, "fig07_session_timelines", w)


def fig_operating(out, d, w):
    ops = _metrics(out, "operating_points")
    if not ops:
        return
    fig, ax = plt.subplots(figsize=(4.6, 3.0))
    x = [o["false_alarm_rate"] * 100 for o in ops]
    for key, lab, col, mk in (("recall", "Known families", C["blue"], "o"), ("unseen_recall", "Unseen families", C["orange"], "s"),
                              ("breach_recall", "Breach sessions", C["red"], "^")):
        v = [o[key] for o in ops]
        if any(vv is not None for vv in v):
            ax.plot(x, v, marker=mk, color=col, label=lab)
    ax.set_xlabel("False-alarm rate on test sessions (%)"); ax.set_ylabel("Share of malicious sessions flagged")
    ax.set_ylim(0, 1.02); ax.set_title("GRU operating points (thresholds from val_cal)")
    ax.legend(frameon=False)
    _save(fig, d, "fig08_operating_points", w)


def fig_learning_curve(out, d, w):
    lc = _metrics(out, "learning_curve")
    if not lc:
        return
    fig, axes = plt.subplots(1, 3, figsize=(8.4, 2.7))
    for ax, k, lab in zip(axes, ("val_cal_normal_loss", "val_cal_pr_auc", "val_fit_recall"),
                          ("Next-event loss, val_cal normal\n(lower is better)", "PR-AUC, val_cal", "Recall, val_fit")):
        rows = [r for r in lc["summary"] if r[k] is not None]
        x = [r["train_sessions"] for r in rows]
        m = [r[k]["mean"] for r in rows]
        lo = [r[k]["mean"] - r[k]["min"] for r in rows]
        hi = [r[k]["max"] - r[k]["mean"] for r in rows]
        ax.errorbar(x, m, yerr=[lo, hi], marker="o", color=C["blue"], capsize=3, lw=1.6)
        for r, xi, mi in zip(rows, x, m):
            ax.annotate(f"{r['fraction']:.0%}", (xi, mi), textcoords="offset points", xytext=(0, 6), ha="center", fontsize=7)
        ax.set_xlabel("Training sessions"); ax.set_title(lab, fontsize=9)
    fig.suptitle("Learning curve (mean of seeds, bars = range)", fontsize=10)
    fig.tight_layout()
    _save(fig, d, "fig09_learning_curve", w)


# ---------------------------------------------------------------- tables
def write_tables(out: Path, written: list) -> None:
    d = out / "tables"; d.mkdir(exist_ok=True)
    tables = {}
    rows = []
    for key, lab, *_ in MODELS:
        r = _metrics(out, key)
        if not r:
            continue
        t, ci = r["test"], r["test"].get("ci95") or {}
        u, fa = r.get("test_unseen") or {}, r.get("faults") or {}
        rows.append([lab, r["method"], _fmt(t["pr_auc"], ci.get("pr_auc")), _fmt(t["recall"], ci.get("recall")),
                     f"{t['false_alerts_per_1000_legitimate_sessions']:.1f}", _fmt(t["precision"]), _fmt(t["f1"]),
                     _fmt(u.get("recall")), _fmt((u.get("vs_test_non_malicious") or {}).get("pr_auc")),
                     _fmt(fa.get("recall_on_breach_sessions"))])
    tables["table1_sequence_models"] = (pd.DataFrame(rows, columns=["Model", "Score", "PR-AUC", "Recall", "False alerts /1000",
                                                                    "Precision", "F1", "Unseen recall", "Unseen PR-AUC",
                                                                    "Breach recall"]),
                                        "Session-level detection by the sequence models (95% run-level intervals in brackets).")
    ops = _metrics(out, "operating_points")
    if ops:
        tables["table2_operating_points"] = (pd.DataFrame([[o["rule"], f"{o['threshold']:.3f}", _fmt(o["recall"]),
                                                            f"{100 * o['false_alarm_rate']:.2f}%", o["false_alerts"],
                                                            _fmt(o["unseen_recall"]), _fmt(o["breach_recall"])] for o in ops],
                                                          columns=["Rule", "Threshold", "Recall", "FAR", "False alerts",
                                                                   "Unseen recall", "Breach recall"]),
                                             "GRU at different alert thresholds, each chosen on validation sessions.")
    g = _metrics(out, "gru")
    fam = []
    for part, tag in (("test", ""), ("test_unseen", " (held out)"), ("faults", " (fault set)")):
        for x in (g.get(part) or {}).get("per_family", []):
            fam.append([x["family"] + tag, x["sessions"], _fmt(x["flagged_malicious"]), _fmt(x["flagged_non_malicious"])])
    if fam:
        tables["table3_per_family"] = (pd.DataFrame(fam, columns=["Scenario", "Sessions", "Flagged (malicious)", "Flagged (non-malicious)"]),
                                       "Share of sessions flagged per scenario, GRU.")
    xc = _metrics(out, "xgb_comparison")
    if xc:
        rows = []
        for key, lab, *_ in MODELS:
            x = xc["models"].get(key, {})
            rows += [[lab, p, x[p]["sessions"], _fmt(x[p]["gru_recall"]), _fmt(x[p]["xgb_recall"]), _fmt(x[p]["either_recall"]),
                      x[p]["only_gru"], _fmt(x[p]["either_false_alarm_rate"])] for p in ("test", "test_unseen", "faults") if p in x]
        tables["table4_sequence_vs_xgboost"] = (pd.DataFrame(rows, columns=["Model", "Split", "Attack sessions", "Recall (model)", "Recall (XGBoost)",
                                                                           "Either", "Only seq. model", "FAR either"]),
                                                f"Session recall of each sequence model and XGBoost ({xc.get('xgb_version', '')}) on the same sessions.")
    st = _metrics(out, "single_members")
    if st:
        rows = [[f"single network, seed {m['seed']}", _fmt(m["test_pr_auc"]), _fmt(m["test_recall"]), _fmt(m["test_false_alarm_rate"]),
                 _fmt(m["unseen_recall"]), _fmt(m["breach_recall"])] for m in st["members"]]
        e = st["ensemble"]
        rows.append(["ensemble (main)", _fmt(e["test_pr_auc"]), _fmt(e["test_recall"]), _fmt(e["test_false_alarm_rate"]),
                     _fmt(e["unseen_recall"]), _fmt(e["breach_recall"])])
        tables["table5_ensemble_vs_members"] = (pd.DataFrame(rows, columns=["Model", "Test PR-AUC", "Test recall", "Test FAR",
                                                                            "Unseen recall", "Breach recall"]),
                                                "Main GRU ensemble against its members trained on their own.")
    tg = _metrics(out, "triggers")
    if tg.get("gru"):
        rows = [[p, r["family"], r["trigger"], r["phase"], r["sessions"]]
                for p in ("test", "test_unseen", "faults") for r in tg["gru"].get(p, {}).get("top_triggers", [])]
        tables["table7_alert_triggers"] = (pd.DataFrame(rows, columns=["Split", "Family", "Trigger (previous -> event)", "When", "Sessions"]),
                                           "Events that set off the main model's alerts on attack sessions.")
    lc = _metrics(out, "learning_curve")
    if lc:
        f3 = lambda v: "n/a" if v is None else f"{v['mean']:.3f}"
        tables["table6_learning_curve"] = (pd.DataFrame([[f"{r['fraction']:.0%}", r["train_sessions"],
                                                          "n/a" if r["val_cal_normal_loss"] is None else f"{r['val_cal_normal_loss']['mean']:.4f}",
                                                          f3(r["val_cal_pr_auc"]), f3(r["val_fit_recall"])] for r in lc["summary"]],
                                                        columns=["Training runs", "Training sessions", "Val loss", "Val PR-AUC",
                                                                 "Val recall"]),
                                           "GRU learning curve on validation data (mean over seeds). " + lc["verdict"]["conclusion"] + ".")
    for name, (df, cap) in tables.items():
        df.to_csv(d / f"{name}.csv", index=False)
        (d / f"{name}.tex").write_text(_tex(df, cap, "tab:gru_" + name))
        written += [d / f"{name}.csv", d / f"{name}.tex"]


def make_all(out: str | Path) -> list[Path]:
    out = Path(out)
    d = out / "figures"; d.mkdir(exist_ok=True)
    written: list[Path] = []
    for fn in (fig_training, fig_pr, fig_scores, fig_families, fig_delay, fig_vs_xgb, fig_timelines, fig_operating,
               fig_learning_curve):
        try:
            fn(out, d, written)
        except Exception as exc:  # noqa: BLE001 - one broken figure must not stop the others
            print(f"  figure {fn.__name__} skipped: {exc.__class__.__name__}: {exc}")
    write_tables(out, written)
    return written


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default="security_pipeline/artifacts/gru")
    a = ap.parse_args()
    w = make_all(a.out)
    print(f"{len(w)} files written under {a.out}")


if __name__ == "__main__":
    main()
