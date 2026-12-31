"""Batch 4 generator: plans, family labels and request bodies are consistent (no server needed)."""
import random

import pytest

from security_pipeline import common as C
from security_pipeline.runner.orchestrator import FAULT_PLANS, PLANS, SCENARIOS
from security_pipeline.runner.sim import ai_risk_body, vault_form


def test_every_planned_scenario_exists_and_attacks_have_a_class():
    for plan, mix in PLANS.items():
        for name in mix:
            assert name in SCENARIOS, f"{plan}: unknown scenario {name}"
            if not name.startswith(("N-", "B-")):
                assert C.FAMILY_CLASS[name] in C.ATTACK_CLASSES


def test_batch4_plans_keep_the_batch3_mix_and_add_the_new_scenarios():
    v3, v4 = PLANS["full_v3"], PLANS["full_v4"]
    assert all(v4[k] == n for k, n in v3.items())                       # batch-3 part unchanged
    assert {"N-VAULT", "N-DIAB", "N-SHOP", "N-CONSOLE", "B-VAULT", "UA-5", "UA-6", "API-4"} <= set(v4) - set(v3)
    assert C.HELD_OUT_FAMILIES == {"AUTH-2", "UA-4", "CS-1"}             # unchanged, so splits stay comparable
    assert FAULT_PLANS == {"faults", "faults4"} and "UA-5" in PLANS["faults4"]


def test_ai_screening_questionnaires_are_valid():
    pytest.importorskip("pydantic")
    import sys
    sys.path.insert(0, str(C.BACKEND))
    from schemas.diabetes import TransferNAMIInput

    rng = random.Random(0)
    modes = set()
    for _ in range(300):
        body = ai_risk_body(rng)
        TransferNAMIInput(**body)                                        # raises if the server would answer 422
        modes.add(body["research_mode"])
    assert modes == {"original_brfss", "adapted_questionnaire"}
    assert set(vault_form(rng)) == {"title", "document_type", "document_date"}
