"""
Phase 5 in one command: collect the evidence, learn the combiner on validation sessions, assess and evaluate.

    python -m security_pipeline.fusion.run_all --dataset datasets/v1.3

Uses the newest security_pipeline/artifacts/xgboost_vN/binary_pre and gru_vN/gru unless --xgb / --gru are given.
Results go to the next numbered folder (security_pipeline/artifacts/fusion_v1, ...) unless --out is given.

    model/fusion.json                 the engine: weights and thresholds of every combiner, expected model versions
    predictions/assessments.jsonl     one stored assessment per evaluated session, with its evidence (step 10)
    predictions/sessions.csv          one row per session: labels, detector outputs, level, probability
    metrics/*.json, summary.json, REPORT.md, figures/
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

from ..models import versioning
from .engine import LEVELS, FusionEngine
from .evaluate import (PARTS, ablation, assess_all, honest_by_scenario, per_family, sess01_check, split_metrics,
                       with_levels)
from .evidence import collect, feature_matrix
from .train import TARGET_HIGH, TARGET_MEDIUM, fit_all


def _p(x, d=1):
    return "n/a" if x is None else f"{100 * x:.{d}f}%"


def _ci(c):
    return "" if not c else f" ({100 * c[0]:.1f}-{100 * c[1]:.1f}%)"


def write_report(out: Path, S: dict) -> None:
    L = [f"# Phase 5 risk fusion: {S['version']}", "",
         f"Dataset `{S['dataset']}`; XGBoost `{S['versions']['xgb']}` (threshold {S['versions']['xgb_threshold']:.4f}), "
         f"GRU `{S['versions']['gru']}` (threshold {S['versions']['gru_threshold']:.3f}), context rules. "
         f"Combiner fitted on {S['training'][0]['sessions']:,} validation sessions; thresholds: "
         f"{TARGET_MEDIUM:.0%} (medium, watch list) and {TARGET_HIGH:.0%} (high, alert) of honest validation sessions. "
         "Alert = high or critical.", "",
         "## Detection and false alarms per session", "",
         "| Split | Detector | Attack sessions flagged | Honest sessions flagged |", "|---|---|---|---|"]
    for part in PARTS:
        m = S["splits"].get(part)
        if not m:
            continue
        for n in m["recall"]:
            key = {"Fusion: alert": "", "Fusion: watch list or alert": "watch_", "Any of the three": "any_"}.get(n)
            extra_r = _ci(m["ci95"][f"{key}recall"]) if key is not None else ""
            extra_f = _ci(m["ci95"][f"{key}false_alarm_rate"]) if key is not None else ""
            L.append(f"| {part} ({m['attack_sessions']} / {m['honest_sessions']}) | {n} | {_p(m['recall'][n])}{extra_r} | "
                     f"{_p(m['false_alarm_rate'][n], 2)}{extra_f} |")
    L += ["", "## Levels", "", "| Split | Sessions | " + " | ".join(LEVELS) + " | unassessed |", "|---|---|" + "---|" * 5]
    for part in PARTS:
        m = S["splits"].get(part)
        if not m:
            continue
        for who in ("attack", "honest"):
            c = m[f"levels_{who}"]
            L.append(f"| {part} | {who} | " + " | ".join(str(c[l]) for l in (*LEVELS, "unassessed")) + " |")
    L += ["", "## Per attack family (share of attack sessions)", "",
          "| Split | Family | Sessions | XGBoost | GRU | Rules | Any | Fusion watch or alert | Fusion alert | Critical |",
          "|---|---|---|---|---|---|---|---|---|---|"]
    for r in S["per_family"]:
        L.append(f"| {r['part']} | {r['family']} | {r['sessions']} | {_p(r['XGBoost alone'], 0)} | {_p(r['GRU alone'], 0)} | "
                 f"{_p(r['Context rules alone'], 0)} | {_p(r['Any of the three'], 0)} | {_p(r['Fusion: watch list or alert'], 0)} | "
                 f"{_p(r['Fusion: alert'], 0)} | {_p(r['Fusion: critical'], 0)} |")
    L += ["", "## Honest test sessions flagged, per scenario", "",
          "| Scenario | Sessions | XGBoost | Rules | Any | Fusion watch or alert | Fusion alert |", "|---|---|---|---|---|---|---|"]
    for r in S["honest_by_scenario"]:
        if r["Any of the three"] or r["Fusion: watch list or alert"]:
            L.append(f"| {r['family']} | {r['sessions']} | {_p(r['XGBoost alone'])} | {_p(r['Context rules alone'])} | "
                     f"{_p(r['Any of the three'])} | {_p(r['Fusion: watch list or alert'])} | {_p(r['Fusion: alert'])} |")
    L += ["", f"## Sensitivity (step 8): raising watch-list sessions to an alert is {'ON' if S['raise_by_sensitivity'] else 'OFF'}", "",
          "| Split | Attack sessions raised | Honest sessions raised | Watch list, sensitive (attack) | Watch list, sensitive (honest) |",
          "|---|---|---|---|---|"]
    for part in PARTS:
        m = S["splits"].get(part)
        if m:
            w = m["watch_list_sensitive"]
            L.append(f"| {part} | {m['raised_by_sensitivity']['attack']} | {m['raised_by_sensitivity']['honest']} | "
                     f"{w['attack']} | {w['honest']} |")
    s1 = S["sess01"]
    L += ["", "## SESS-01 (decision 3)", "",
          f"- Honest sessions with SESS-01: {s1['honest_with_sess01']}; levels {s1['honest_with_sess01_levels']}",
          f"- Sessions capped at medium because SESS-01 was the only strong signal: {s1['capped_sessions']}",
          f"- Stolen sessions (CS-1): {s1['cs1_sessions']}; levels {s1['cs1_levels']}; high or above {_p(s1['cs1_high_or_above'])}",
          "", "## Without one detector (step 4)", "",
          "| Removed | Split | Attack watch or alert | Attack alert | Honest watch or alert | Honest alert |", "|---|---|---|---|---|---|"]
    for name, row in S["ablation"].items():
        for part, m in row.items():
            L.append(f"| {name} | {part} | {_p(m['recall_medium'])} | {_p(m['recall_high'])} | {_p(m['false_alarm_medium'], 2)} | "
                     f"{_p(m['false_alarm_high'], 2)} |")
    L += ["", "## Combiners (weights on standardised features; thresholds from out-of-fold validation scores)", "",
          "| Detectors | Val sessions | Weights | Watch threshold | Alert threshold | Val honest at alert | Val attacks at alert |",
          "|---|---|---|---|---|---|---|"]
    for t in S["training"]:
        w = ", ".join(f"{k} {v:+.2f}" for k, v in t["weights"].items())
        L.append(f"| {t['variant']} | {t['sessions']:,} | {w} | {t['t_medium']:.4f} | {t['t_high']:.4f} | "
                 f"{_p(t['oof_false_alarm_high'], 2)} | {_p(t['oof_recall_high'])} |")
    L += ["", f"Sessions without an XGBoost output (no request rows): {S['sessions_without_xgb']}. "
          f"Speed: {S['ms_per_session']:.3f} ms per assessment. Run time {S['seconds']:.0f} s."]
    (out / "REPORT.md").write_text("\n".join(L) + "\n")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True)
    ap.add_argument("--xgb", help="XGBoost binary_pre folder (default: newest xgboost_vN/binary_pre)")
    ap.add_argument("--gru", help="GRU model folder (default: newest gru_vN/gru)")
    ap.add_argument("--out", help="default: next free security_pipeline/artifacts/fusion_vN")
    ap.add_argument("--bootstrap", type=int, default=1000)
    ap.add_argument("--raise-by-sensitivity", action="store_true",
                    help="let sensitivity raise a watch-list session to an alert (fusion_v2's rule; off since fusion_v3)")
    a = ap.parse_args()
    t0 = time.time()
    xdir = Path(a.xgb) if a.xgb else (versioning.latest_dir("xgboost") or Path("missing")) / "binary_pre"
    gdir = Path(a.gru) if a.gru else (versioning.latest_dir("gru") or Path("missing")) / "gru"
    for what, d, f in (("XGBoost", xdir, "model.json"), ("GRU", gdir, "config.json")):
        if not (d / f).exists():
            raise SystemExit(f"no {what} model in {d}; give --{'xgb' if what == 'XGBoost' else 'gru'} DIR")
    out = Path(a.out) if a.out else versioning.next_dir("fusion")
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} already contains results; choose another --out or leave it out for the next free number")
    for sub in ("model", "metrics", "predictions"):
        (out / sub).mkdir(parents=True, exist_ok=True)
    version = versioning.label(out)
    print(f"results -> {out}   (version {version})\n  XGBoost {xdir}\n  GRU     {gdir}")

    print("[1/4] collecting the evidence (steps 1-3)")
    j, versions = collect(a.dataset, xdir, gdir)
    F = feature_matrix(j, versions)

    print("[2/4] learning the combiners on validation sessions (steps 5-6)")
    combiners, training = fit_all(j, F)
    engine = FusionEngine(combiners, {"xgb": versions["xgb"], "gru": versions["gru"], "rules": versions["rules"]}, version,
                          raise_by_sensitivity=a.raise_by_sensitivity)
    engine.save(out / "model" / "fusion.json")
    (out / "model" / "detectors.json").write_text(json.dumps(versions, indent=1))
    full = training[0]
    print(f"  all three: weights {full['weights']}; thresholds medium {full['t_medium']:.4f}, high {full['t_high']:.4f}")

    print("[3/4] assessing and evaluating (steps 4, 7-10)")
    ev = j[j["part"].isin(("val_fit", "val_cal", *PARTS))].reset_index(drop=True)
    assessments, ms = assess_all(engine, ev, versions)
    k = with_levels(ev, assessments)
    with (out / "predictions" / "assessments.jsonl").open("w") as fh:
        for part, a_ in zip(ev["part"], assessments):
            fh.write(json.dumps({"part": part, **a_.to_record()}, default=float) + "\n")
    keep = ["source", "session_key", "part", "family", "label_class", "label_binary", "breach", "anonymous", "events",
            "xgb_max_p", "xgb_n_over", "gru_score", "n_violation", "n_blocked", "sess01", "max_sensitivity", "suspicious_sensitivity",
            "variant", "partial_evidence", "probability", "level", "by_sensitivity", "sess01_capped"]
    k[keep].to_csv(out / "predictions" / "sessions.csv", index=False)
    S = {"version": version, "dataset": str(Path(a.dataset).name), "versions": versions, "training": training,
         "raise_by_sensitivity": a.raise_by_sensitivity,
         "splits": split_metrics(k, versions, a.bootstrap), "per_family": per_family(k, versions),
         "honest_by_scenario": honest_by_scenario(k, versions), "sess01": sess01_check(k),
         "sessions_without_xgb": int(j["xgb_max_p"].isna().sum()), "ms_per_session": ms}
    for part in PARTS:
        m = S["splits"].get(part)
        if m:
            print(f"  {part}: fusion alert recall {_p(m['recall']['Fusion: alert'])}, false alarms "
                  f"{_p(m['false_alarm_rate']['Fusion: alert'], 2)}; watch list or alert on honest "
                  f"{_p(m['false_alarm_rate']['Fusion: watch list or alert'], 2)}; any of three {_p(m['recall']['Any of the three'])}, "
                  f"{_p(m['false_alarm_rate']['Any of the three'], 2)}")
    print("  without one detector")
    S["ablation"] = ablation(engine, j, versions)

    print("[4/4] report")
    S["seconds"] = round(time.time() - t0, 1)
    for key in ("training", "splits", "per_family", "honest_by_scenario", "sess01", "ablation"):
        (out / "metrics" / f"{key}.json").write_text(json.dumps(S[key], indent=1, default=float))
    (out / "summary.json").write_text(json.dumps(S, indent=1, default=float))
    write_report(out, S)
    from .plots import make_all
    n = len(make_all(out, S))
    print(f"done in {S['seconds']:.0f} s: {out / 'REPORT.md'}, {n} figure files")


if __name__ == "__main__":
    main()
