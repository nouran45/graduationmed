"""Quick checks for Phase 4A (no real dataset needed):  python -m pytest -q security_pipeline/tests"""
import json

import numpy as np
import pandas as pd
import pytest

from security_pipeline.models.xgboost.feature_config import assert_no_leakage, feature_columns
from security_pipeline.models.xgboost.train import apply_calibration, choose_threshold, fit_calibration, train_and_save

FEATS = [f"f_x{i}" for i in range(6)]
CUR = ["cur_status"]


def _fake_dataset(tmp_path, n_runs=120, seed=0):
    rng = np.random.default_rng(seed)
    rows = []
    for r in range(n_runs):
        attack = r % 4 == 0
        split = ["train", "train", "train", "val", "test"][r % 5] if r < n_runs - 6 else "test_unseen"
        fam = ("AUTH-1" if split != "test_unseen" else "AUTH-2") if attack else "N-BROWSE"
        for k in range(8):
            x = rng.normal(1.5 if attack else 0.0, 1.0, len(FEATS))
            rows.append({**{f: x[i] for i, f in enumerate(FEATS)}, "cur_status": 401 if attack else 200,
                         "label_class": "authentication_abuse" if attack else "normal", "label_binary": int(attack),
                         "family": fam, "run_id": f"run-{r}", "split": split, "violation_succeeded": 0,
                         "request_id": f"req_{r}_{k}", "session_key": f"s{r}", "timestamp": "2026-01-01T00:00:00Z"})
    d = tmp_path / "vtest"
    d.mkdir()
    pd.DataFrame(rows).to_csv(d / "xgb_features.csv", index=False)
    (d / "manifest.json").write_text(json.dumps({"version": "vtest", "feature_columns": FEATS, "post_response_columns": CUR}))
    return d


def test_labels_can_never_be_features():
    with pytest.raises(ValueError):
        assert_no_leakage(["f_x0", "label_binary"])
    with pytest.raises(ValueError):
        assert_no_leakage(["run_id"])


def test_feature_sets_and_drop():
    m = {"feature_columns": FEATS, "post_response_columns": CUR}
    assert feature_columns(m, "pre") == FEATS
    assert feature_columns(m, "post") == FEATS + CUR
    assert "f_x0" not in feature_columns(m, "pre", ("f_x0",))
    with pytest.raises(ValueError):
        feature_columns(m, "pre", ("f_unknown",))


def test_threshold_respects_false_alarm_target():
    rng = np.random.default_rng(1)
    p = np.concatenate([rng.uniform(0, 0.6, 1000), rng.uniform(0.4, 1, 200)])
    y = np.concatenate([np.zeros(1000), np.ones(200)]).astype(int)
    thr = choose_threshold(p, y, 0.01)
    assert ((p >= thr) & (y == 0)).sum() / 1000 <= 0.01


def test_calibration_is_monotone_and_bounded():
    rng = np.random.default_rng(2)
    p = rng.uniform(0, 1, 500); y = (rng.uniform(0, 1, 500) < p).astype(int)
    cal = fit_calibration(p, y)
    q = apply_calibration(cal, np.linspace(0, 1, 50))
    assert np.all(np.diff(q) >= -1e-12) and q.min() >= 0 and q.max() <= 1


def test_train_save_predict_roundtrip(tmp_path):
    from security_pipeline.models.xgboost.data import load_dataset
    from security_pipeline.models.xgboost.predict import XGBDetector
    ds = load_dataset(_fake_dataset(tmp_path))
    out = tmp_path / "model"
    meta = train_and_save(ds, out, "binary", "pre", (), {"max_depth": 2}, 0.05)
    for f in ("model.json", "feature_order.json", "calibration.json", "threshold.json", "metadata.json"):
        assert (out / f).exists()
    res = XGBDetector(out).predict(ds.part("test").head(5))
    assert set(res[0]) >= {"known_attack_probability", "alert", "model_version", "prediction_timestamp"}
    assert res[0]["model_version"] == meta["model_version"]
    with pytest.raises(ValueError):                         # a request missing a feature is refused, not guessed
        XGBDetector(out).predict(ds.part("test").drop(columns=["f_x0"]).head(1))
