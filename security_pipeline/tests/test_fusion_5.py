"""Phase 5 risk fusion: each plan step and each agreed decision, on hand-made evidence (no dataset needed)."""
from __future__ import annotations

import json

import numpy as np
import pytest

pd = pytest.importorskip("pandas")
pytest.importorskip("sklearn")

from security_pipeline.fusion.engine import (CRITICAL, HIGH, LOW, MEDIUM, UNASSESSED, Combiner, Evidence, FusionEngine,
                                             GRUOutput, RulesOutput, XGBOutput, variant_features)
from security_pipeline.fusion.train import VARIANTS, choose_threshold, fit_variant

V = {"xgb": "xgb-v4", "gru": "gru-v5", "rules": "context_rules"}
W = {"xgb_logit_max": 1.0, "xgb_n_over": 0.5, "gru_ratio": 2.0, "sess01": 1.0, "blocked": 0.5}


def engine(sess01_weight: float = 1.0, raise_by_sensitivity: bool = False) -> FusionEngine:
    combs = {}
    for av in VARIANTS:
        cols = variant_features(av)
        coef = [sess01_weight if c == "sess01" else W[c] for c in cols]
        combs["+".join(av)] = Combiner(cols, [0.0] * len(cols), [1.0] * len(cols), coef, -4.0, 0.5, 0.9)
    return FusionEngine(combs, V, "fusion_test", raise_by_sensitivity)


def ev(p=0.01, n_over=0, gru=0.5, violation=0, blocked=0, sess01=False, sens="low", n=10, **kw) -> Evidence:
    return Evidence("s1", n, kw.get("session_sens", sens), kw.get("req_sens", sens),
                    kw.get("xgb", XGBOutput(p, n_over, 0.25, V["xgb"], n)),
                    kw.get("gru_out", GRUOutput(gru * 4.0, 4.0, V["gru"], n)),
                    kw.get("rules", RulesOutput(violation, blocked, sess01,
                                                [{"rule_id": "RX-01", "request_id": "r1"}] * violation, V["rules"], n)))


def test_quiet_session_is_low():
    a = engine().assess(ev())
    assert a.level == LOW and not a.partial_evidence and a.variant == "xgb+gru+rules"


def test_violation_is_always_critical():                    # step 7, decision 1
    a = engine().assess(ev(violation=1))
    assert a.level == CRITICAL and a.probability < 0.5 and "RX-01" in a.reasons[0]
    only_rules = engine().assess(ev(violation=2, xgb=None, gru_out=None))
    assert only_rules.level == CRITICAL and only_rules.partial_evidence


def test_models_alone_never_reach_critical():               # decision 1
    a = engine().assess(ev(p=0.999, n_over=30, gru=5.0, blocked=10))
    assert a.level == HIGH


def test_missing_output_uses_the_matching_combiner():       # step 4
    a = engine().assess(ev(gru_out=None))
    assert a.variant == "xgb+rules" and a.partial_evidence and a.detector_status["gru"] == "missing"
    assert any("partial evidence" in r for r in a.reasons)


def test_wrong_version_and_stale_outputs_are_not_used():    # step 4
    e = ev(p=0.999, n_over=9)
    e.xgb.model_version = "xgb-v3"
    a = engine().assess(e)
    assert a.detector_status["xgb"] == "wrong_version" and a.variant == "gru+rules" and a.level == LOW
    e = ev(p=0.999, n_over=9)
    e.xgb.events_seen = 7                                   # does not cover the session's latest events
    assert engine().assess(e).detector_status["xgb"] == "stale"


def test_no_usable_output_is_not_assessed():
    a = engine().assess(ev(xgb=None, gru_out=None, rules=None))
    assert a.level == UNASSESSED and a.probability is None


def test_sensitivity_is_a_reason_and_does_not_change_the_level():  # step 8 since fusion_v3
    e = engine()
    watch = e.assess(ev(p=0.97, n_over=1, sens="high"))      # combined probability between 0.5 and 0.9
    assert watch.level == MEDIUM and any(r.startswith("on the watch list") for r in watch.reasons)
    assert e.assess(ev(sens="high")).level == LOW


def test_fusion_v2_sensitivity_rule_can_be_switched_back_on():     # step 8 as in fusion_v2
    e = engine(raise_by_sensitivity=True)
    medium = ev(p=0.97, n_over=1)
    assert e.assess(medium).level == MEDIUM
    raised = e.assess(ev(p=0.97, n_over=1, sens="high"))
    assert raised.level == HIGH and any(r.startswith("raised to an alert") for r in raised.reasons)
    assert e.assess(ev(sens="high")).level == LOW
    # what counts is the most suspicious request, not any route the session touched
    assert e.assess(ev(p=0.97, n_over=1, session_sens="high", req_sens="low")).level == MEDIUM
    # without an XGBoost output the session's most sensitive route is used
    no_xgb = e.assess(ev(xgb=None, gru=3.0, session_sens="high", req_sens=None))
    assert no_xgb.level == HIGH and any("session touched" in r for r in no_xgb.reasons)
    assert engine().assess(ev(xgb=None, gru=3.0, session_sens="high", req_sens=None)).level == MEDIUM


def test_network_change_alone_stays_at_medium():            # decision 3
    e = engine(sess01_weight=12.0)                             # SESS-01 alone would pass the strict threshold
    alone = e.assess(ev(sess01=True))
    assert alone.probability >= 0.9 and alone.level == MEDIUM and any("capped" in r for r in alone.reasons)
    alone_sensitive = engine(sess01_weight=12.0, raise_by_sensitivity=True).assess(ev(sess01=True, sens="high"))
    assert alone_sensitive.level == MEDIUM
    with_more = e.assess(ev(sess01=True, p=0.95, n_over=3))   # other evidence also passes the normal threshold
    assert with_more.level == HIGH


def test_record_keeps_the_evidence_and_is_json():           # step 10
    r = engine().assess(ev(p=0.9, n_over=1, violation=1)).to_record()
    s = json.dumps(r)
    assert r["evidence"]["xgb"]["max_p"] == 0.9 and r["evidence"]["rules"]["violations"][0]["rule_id"] == "RX-01"
    assert set(r["contributions"]) == set(W) and "model_version" in s and r["fusion_version"] == "fusion_test"


def test_save_and_load_give_the_same_assessment(tmp_path):
    e = engine(raise_by_sensitivity=True)
    e.save(tmp_path / "fusion.json")
    e2 = FusionEngine.load(tmp_path / "fusion.json")
    for x in (ev(), ev(p=0.9, n_over=1, sens="high"), ev(violation=1), ev(gru_out=None)):
        a, b = e.assess(x, now="t"), e2.assess(x, now="t")
        assert a.to_record() == b.to_record()


def test_thresholds_must_be_ordered():
    with pytest.raises(ValueError):
        Combiner(["gru_ratio"], [0.0], [1.0], [1.0], 0.0, 0.9, 0.5)


def test_threshold_rule_keeps_false_alarms_at_target():
    rng = np.random.default_rng(0)
    p, y = rng.random(2000), (rng.random(2000) < 0.1).astype(int)
    t = choose_threshold(p, y, 0.01)
    assert (p[y == 0] >= t).mean() <= 0.01


def test_training_learns_sensible_weights():               # step 6 on synthetic validation sessions
    rng = np.random.default_rng(1)
    n = 1200
    y = (rng.random(n) < 0.15).astype(int)
    F = pd.DataFrame({"xgb_logit_max": rng.normal(-3, 1, n) + 4 * y, "xgb_n_over": np.log1p(rng.poisson(0.1 + 3 * y)),
                      "gru_ratio": rng.normal(0.4, 0.1, n) + 0.6 * y, "sess01": (rng.random(n) < 0.02).astype(float),
                      "blocked": np.log1p(rng.poisson(0.1 + y))})
    groups = np.arange(n) // 3
    comb, info = fit_variant(F, y, groups, ("xgb", "gru", "rules"))
    assert info["oof_false_alarm_medium"] <= 0.03 and info["oof_false_alarm_high"] <= 0.01
    assert info["weights"]["xgb_logit_max"] > 0 and info["weights"]["gru_ratio"] > 0
    assert comb.t_high >= comb.t_medium and info["oof_recall_high"] > 0.8


def test_sensitivity_comes_from_the_backend_table_and_phase5_overrides(monkeypatch):   # decision 2
    from security_pipeline.fusion import sensitivity
    from security_pipeline.fusion.evidence import route_sensitivity
    sens = route_sensitivity()
    assert sens({"endpoint_template": "/api/medical-documents"}) == "high"      # backend registry
    assert sens({"endpoint_template": "/"}) == "low"
    monkeypatch.setitem(sensitivity.OVERRIDES, "/", "high")
    assert route_sensitivity()({"endpoint_template": "/"}) == "high"            # a Phase 5 override wins
    assert sens({"route_sensitivity": "medium"}) == "medium"                    # no template: the recorded value
    assert sens({"endpoint_template": "/api/checkout/history"}) == "high"       # the review's decisions (fusion_v2)
    assert sens({"endpoint_template": "/api/saved-products"}) == "medium"
