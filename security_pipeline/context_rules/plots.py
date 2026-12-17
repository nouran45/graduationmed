"""
Phase 4C figures and tables (same style as Phase 4A/4B).

    python -m security_pipeline.context_rules.plots --out security_pipeline/artifacts/context_rules_v1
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

from ..models.xgboost.plots import C, _fmt, _save, _tex  # noqa: E402

RES_COL = {"pass": C["green"], "violation": C["red"], "blocked": C["orange"], "suspicious": C["purple"], "unknown": C["grey"]}
DET_COL = {"Context rules": C["purple"], "XGBoost": C["blue"], "GRU": C["orange"], "XGBoost + GRU": C["sky"], "All three": C["black"]}


def _j(out: Path, name: str):
    p = out / "metrics" / f"{name}.json"
    return json.loads(p.read_text()) if p.exists() else None


def fig_outcomes(out, d, w):
    rows = _j(out, "outcomes")
    if not rows:
        return
    df = pd.DataFrame(rows)
    df["group"] = (df["rule_id"] + "\n" + df["traffic"].map({"attack": "attack", "legitimate": "legit."})
                   + (df["source"] == "faults").map({True: " (fault set)", False: ""}))
    df = df.sort_values(["rule_id", "source", "traffic"])
    fig, ax = plt.subplots(figsize=(6.4, 0.28 * len(df) + 1.0))
    y = np.arange(len(df)); left = np.zeros(len(df))
    tot = df[list(RES_COL)].sum(axis=1).replace(0, 1).to_numpy()
    for k, col in RES_COL.items():
        v = df[k].to_numpy() / tot
        ax.barh(y, v, left=left, color=col, label=k)
        left += v
    ax.set_yticks(y, [g.replace("\n", "  ") for g in df["group"]], fontsize=7); ax.invert_yaxis()
    ax.set_xlim(0, 1); ax.set_xlabel("Share of the rule's events")
    ax.set_title("Result of each rule on legitimate and attack events")
    ax.legend(frameon=False, ncol=5, fontsize=7, loc="upper center", bbox_to_anchor=(0.5, -0.06 - 0.5 / len(df)))
    _save(fig, d, "fig01_rule_outcomes", w)


def fig_detectors(out, d, w):
    c = _j(out, "comparison")
    if not c:
        return
    parts = [p for p in ("test", "test_unseen", "faults") if p in c]
    dets = c["detectors"]
    fig, axes = plt.subplots(1, 2, figsize=(8.4, 3.0), gridspec_kw={"width_ratios": [3, 2]})
    x = np.arange(len(parts)); wd = 0.8 / len(dets)
    for i, k in enumerate(dets):
        axes[0].bar(x + i * wd - 0.4 + wd / 2, [c[p]["recall"][k] or 0 for p in parts], wd, color=DET_COL.get(k, C["grey"]), label=k)
    axes[0].set_xticks(x, ["known attacks", "unseen families", "breaches"]); axes[0].set_ylim(0, 1.05)
    axes[0].set_ylabel("Share of attack sessions flagged"); axes[0].set_title("Detection")
    lp = [p for p in parts if c[p]["legitimate_sessions"]]
    x2 = np.arange(len(lp))
    for i, k in enumerate(dets):
        axes[1].bar(x2 + i * wd - 0.4 + wd / 2, [100 * (c[p]["false_alarm_rate"][k] or 0) for p in lp], wd, color=DET_COL.get(k, C["grey"]))
    axes[1].set_xticks(x2, [{"test": "test", "faults": "fault set"}.get(p, p) for p in lp])
    axes[1].set_ylabel("Legitimate sessions flagged (%)"); axes[1].set_title("False alarms")
    fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, ncol=len(dets), loc="lower center", bbox_to_anchor=(0.5, -0.04), fontsize=8)
    fig.tight_layout(rect=(0, 0.08, 1, 1))
    _save(fig, d, "fig02_detectors_compared", w)


def fig_breach_families(out, d, w):
    c = _j(out, "comparison")
    if not c or "faults" not in c:
        return
    fam = c["faults"]["per_family"]
    dets = c["detectors"]
    fig, ax = plt.subplots(figsize=(5.6, 2.8))
    x = np.arange(len(fam)); wd = 0.8 / len(dets)
    for i, k in enumerate(dets):
        ax.bar(x + i * wd - 0.4 + wd / 2, [f[k] for f in fam], wd, color=DET_COL.get(k, C["grey"]), label=k)
    ax.set_xticks(x, [f"{f['family']}\n({f['sessions']})" for f in fam]); ax.set_ylim(0, 1.05)
    ax.set_ylabel("Breach sessions flagged"); ax.set_title("Successful breaches by family (fault set)")
    ax.legend(frameon=False, fontsize=7, ncol=3, loc="upper center", bbox_to_anchor=(0.5, -0.2))
    _save(fig, d, "fig03_breaches_by_family", w)


def fig_sess01(out, d, w):
    rows = _j(out, "per_family")
    if not rows:
        return
    df = pd.DataFrame(rows)
    att = df[df["attack_sessions"] > 0].assign(v=lambda x: x["sess01"], kind="attack")
    fig, ax = plt.subplots(figsize=(5.0, 0.22 * len(att) + 0.9))
    y = np.arange(len(att))
    ax.barh(y, att["v"].fillna(0), color=[C["red"] if f == "CS-1" else C["purple"] for f in att["family"]])
    ax.set_yticks(y, [f"{s}: {f}" for s, f in zip(att["source"], att["family"])], fontsize=7); ax.invert_yaxis()
    ax.set_xlim(0, 1); ax.set_xlabel("Attack sessions with a SESS-01 address change")
    ax.set_title("SESS-01 by attack family (red: stolen session)")
    _save(fig, d, "fig04_sess01_by_family", w)


def write_tables(out: Path, written: list) -> None:
    d = out / "tables"; d.mkdir(exist_ok=True)
    T = {}
    cat = json.loads((out / "catalog.json").read_text()) if (out / "catalog.json").exists() else []
    if cat:
        T["table1_rule_catalog"] = (pd.DataFrame([[r["rule_id"], r["expected"], ", ".join(r["permitted"]) or "-",
                                                   ", ".join(r["forbidden"] + r["attempts"]) or "-", r["source"]] for r in cat],
                                                 columns=["Rule", "Expected condition", "Permitted", "Forbidden / attempts", "Enforced in"]),
                                    "MediCheck context-rule catalog.")
    o = _j(out, "outcomes")
    if o:
        T["table2_rule_outcomes"] = (pd.DataFrame([[r["rule_id"], r["source"], r["traffic"], r["pass"], r["violation"], r["blocked"],
                                                    r["unknown"]] for r in o],
                                                  columns=["Rule", "Data", "Traffic", "Pass", "Violation", "Blocked", "Unknown"]),
                                     "Result of each rule on legitimate and attack events.")
    c = _j(out, "comparison")
    if c:
        rows = []
        for p in ("test", "test_unseen", "faults"):
            if p in c:
                rows.append([p, "recall", c[p]["attack_sessions"]] + [_fmt(c[p]["recall"][k]) for k in c["detectors"]])
                if c[p]["legitimate_sessions"]:
                    rows.append([p, "false alarms", c[p]["legitimate_sessions"]] + [_fmt(c[p]["false_alarm_rate"][k]) for k in c["detectors"]])
        T["table3_detectors_compared"] = (pd.DataFrame(rows, columns=["Split", "Measure", "Sessions"] + c["detectors"]),
                                          "Context rules, XGBoost and GRU on the same sessions.")
    b = _j(out, "breach_requests")
    if b:
        T["table4_breach_requests"] = (pd.DataFrame([[r["family"], r["breach_requests"], r["detected"], _fmt(r["recall"])] for r in b["per_family"]],
                                                    columns=["Family", "Breach requests", "Detected", "Recall"]),
                                       "Requests that really broke an access rule (fault set) and how many the rules marked as violations.")
    for name, (df, cap) in T.items():
        df.to_csv(d / f"{name}.csv", index=False)
        (d / f"{name}.tex").write_text(_tex(df, cap, "tab:rules_" + name))
        written += [d / f"{name}.csv", d / f"{name}.tex"]


def make_all(out: str | Path) -> list[Path]:
    out = Path(out)
    d = out / "figures"; d.mkdir(exist_ok=True)
    written: list[Path] = []
    for fn in (fig_outcomes, fig_detectors, fig_breach_families, fig_sess01):
        try:
            fn(out, d, written)
        except Exception as exc:  # noqa: BLE001
            print(f"  figure {fn.__name__} skipped: {exc.__class__.__name__}: {exc}")
    write_tables(out, written)
    return written


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", required=True)
    print(f"{len(make_all(ap.parse_args().out))} files written")


if __name__ == "__main__":
    main()
