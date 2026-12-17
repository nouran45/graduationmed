"""
Phase 4A feature configuration: which columns of xgb_features.csv the models may use.

The column lists come from the dataset's own manifest.json, so the models always match the dataset they were
built from. Two feature sets:

    pre   the 43 f_* features, known when the request ARRIVES (the main, real-time model: the plan's rule
          "only use information available at the moment the prediction is made")
    post  f_* plus the 18 cur_* features, known only after the RESPONSE (detection after the fact)

Labels and identifiers are never features; assert_no_leakage() refuses any feature list that contains one.
"""
from __future__ import annotations

import json
from pathlib import Path

# columns that describe the answer or identify the row: never usable as model inputs
LABEL_COLUMNS = ("label_class", "label_binary", "family", "run_id", "split", "violation_succeeded",
                 "request_id", "session_key", "timestamp")

CLASSES = ("normal", "benign_operational_anomaly", "authentication_abuse", "unauthorized_access", "api_abuse")
MALICIOUS = ("authentication_abuse", "unauthorized_access", "api_abuse")

# features checked in the ablation: the strongest single features in v1.0 / v2.0 / v1.1 (Phase 3, Section 11)
# plus the two session-length counters that the generator could leak through
ABLATION_FEATURES = ("f_err_rate_300s", "f_req_idx", "f_sess_age_s", "f_role_anon", "f_role_patient")

FEATURE_SETS = ("pre", "post")


def load_manifest(dataset_dir: str | Path) -> dict:
    p = Path(dataset_dir) / "manifest.json"
    if not p.exists():
        raise SystemExit(f"{p} not found: is {dataset_dir} a dataset built by build_dataset?")
    return json.loads(p.read_text())


def feature_columns(manifest: dict, feature_set: str, drop: tuple[str, ...] = ()) -> list[str]:
    if feature_set not in FEATURE_SETS:
        raise ValueError(f"feature_set must be one of {FEATURE_SETS}")
    cols = list(manifest["feature_columns"])
    if feature_set == "post":
        cols += list(manifest["post_response_columns"])
    unknown = [d for d in drop if d not in cols]
    if unknown:
        raise ValueError(f"cannot drop unknown features: {unknown}")
    cols = [c for c in cols if c not in drop]
    assert_no_leakage(cols)
    return cols


def assert_no_leakage(cols: list[str]) -> None:
    bad = [c for c in cols if c in LABEL_COLUMNS or not (c.startswith("f_") or c.startswith("cur_"))]
    if bad:
        raise ValueError(f"label or identifier columns must never be features: {bad}")
