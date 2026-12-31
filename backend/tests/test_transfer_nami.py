"""Transfer-NAMI API tests use synthetic values and never patient data."""
import numpy as np
import pytest
from pydantic import ValidationError

from schemas.diabetes import TransferNAMIInput
from security.event_schema import classify_route
from tests.conftest import auth

ROOT = "/v2/assessments/diabetes"


def questionnaire(mode="original_brfss"):
    return {
        "research_mode": mode,
        "age": 42,
        "height_cm": 170,
        "weight_kg": 79.475,
        "genhlth": 3,
        "mental_days": 2,
        "physical_days": 1,
        "sex": "male",
        "smoke": False,
        "vape": False,
        "exercise": True,
        "high_bp": False,
        "high_chol": True,
        "married": False,
        "alcohol_any": False,
        "education": 4,
        "income": 5 if mode == "original_brfss" else None,
        "race": 1 if mode == "original_brfss" else None,
        "state": 1 if mode == "original_brfss" else None,
    }


def test_questionnaire_derives_bmi_age_group_and_midpoint():
    profile = TransferNAMIInput.model_validate(questionnaire())
    raw = profile.to_model_features()
    assert tuple(raw) == (
        "age_mid", "bmi", "genhlth", "mental_days", "physical_days", "male",
        "obese", "smoke", "vape", "exercise", "high_bp", "high_chol",
        "married", "alcohol_any", "age_group", "income", "education", "race",
        "state",
    )
    assert raw["age_mid"] == 42
    assert raw["age_group"] == 5
    assert raw["bmi"] == pytest.approx(27.5)
    assert raw["obese"] == 0
    assert raw["male"] == 1
    assert raw["smoke"] == 0
    assert raw["exercise"] == 1

    young = TransferNAMIInput.model_validate({
        **questionnaire(),
        "age": 18,
        "research_mode": "adapted_questionnaire",
        "income": None,
        "race": None,
        "state": None,
    }).to_model_features()
    old = TransferNAMIInput.model_validate({
        **questionnaire(),
        "age": 64,
        "research_mode": "adapted_questionnaire",
        "income": None,
        "race": None,
        "state": None,
    }).to_model_features()
    assert (young["age_group"], young["age_mid"]) == (1, 21)
    assert (old["age_group"], old["age_mid"]) == (9, 62)


def test_adapted_mode_allows_missing_demographics_but_rejects_us_substitutions():
    data = questionnaire("adapted_questionnaire")
    data.update({"income": None, "race": None, "state": None, "education": None, "sex": None})
    raw = TransferNAMIInput.model_validate(data).to_model_features()
    assert (raw["income"], raw["race"], raw["state"], raw["education"], raw["male"]) == (
        None, None, None, None, None,
    )

    with pytest.raises(ValidationError):
        TransferNAMIInput.model_validate({**data, "state": 1})
    with pytest.raises(ValidationError):
        TransferNAMIInput.model_validate({**questionnaire(), "state": 3})
    with pytest.raises(ValidationError):
        TransferNAMIInput.model_validate({**questionnaire(), "income": None})
    with pytest.raises(ValidationError):
        TransferNAMIInput.model_validate({**data, "height_cm": 80})


def test_ai_risk_requires_auth(client):
    assert client.post(ROOT + "/ai-risk", json=questionnaire()).status_code == 401


def test_ai_risk_is_available_without_env_and_saves_separate_results(client, monkeypatch):
    import routers.diabetes as diabetes

    monkeypatch.delenv("DIABETES_TRANSFER_NAMI_ENABLED", raising=False)
    observed_modes = []

    def fake_inference(values, mode):
        observed_modes.append(mode)
        return {
            "status": "Experimental AI assessment",
            "explanation": "Experimental AI assessment. This result is not a medical diagnosis.",
            "model_name": "Centered Temporal Transfer-NAMI",
            "assessment_type": "experimental-ai",
            "screening_score": 0.7,
            "threshold": None,
            "above_threshold": None,
            "confirmed": False,
            "research_mode": mode,
            "score_type": "raw_sigmoid_model_output",
            "model_logit": 0.847,
            "base_logit": 0.1,
            "contributions": [{"features": ["num__age_mid"], "contribution": 0.747, "kind": "main"}],
        }

    monkeypatch.setattr(diabetes, "infer_transfer_nami", fake_inference)
    owner, _ = auth(client, "nami.owner@example.com")
    other, _ = auth(client, "nami.other@example.com")

    response = client.post(
        ROOT + "/ai-risk",
        headers=owner,
        json=questionnaire("adapted_questionnaire"),
    )
    assert response.status_code == 200, response.text
    result = response.json()["result"]
    assert result["assessment_type"] == "experimental-ai"
    assert result["method"] == "transfer_nami"
    assert result["confirmed"] is False
    assert result["screening_score"] == 0.7
    assert result.get("threshold") is None
    assert result.get("above_threshold") is None
    assert result["research_mode"] == "adapted_questionnaire"
    assert result["contributions"][0]["kind"] == "main"
    assert observed_modes == ["adapted_questionnaire"]

    research_collection = diabetes.diabetes_research_collection
    stored = research_collection.find_one({"prediction.research_mode": "adapted_questionnaire"})
    assert stored is not None
    assert "inputs" not in stored
    assert client.get(ROOT + "/research-history", headers=owner).json()[0]["id"] == response.json()["id"]
    assert client.get(ROOT + "/research-history", headers=other).json() == []
    assert client.get(ROOT + "/history", headers=owner).json() == []
    assert client.get("/dashboard-history", headers=owner).json() == []


def test_existing_experimental_history_is_hidden_from_clinical_history(client):
    from database import history_collection

    headers, user_id = auth(client, "nami.legacy-record@example.com")
    history_collection.insert_one({
        "user_id": user_id,
        "type": "diabetes",
        "created_at": "2026-01-01T00:00:00Z",
        "prediction": {
            "schema_version": "diabetes-v2",
            "assessment_type": "experimental-ai",
            "method": "transfer_nami",
            "status": "Experimental",
        },
    })
    assert client.get(ROOT + "/history", headers=headers).json() == []
    assert client.get("/dashboard-history", headers=headers).json() == []


def test_missing_model_artifacts_are_reported_as_unavailable(client, monkeypatch, tmp_path):
    import services.transfer_nami as model

    monkeypatch.delenv("DIABETES_TRANSFER_NAMI_ENABLED", raising=False)
    monkeypatch.setattr(model, "CHECKPOINT_PATH", tmp_path / "missing.pt")
    model._load_model_bundle.cache_clear()
    headers, _ = auth(client, "nami.noartifact@example.com")
    response = client.post(
        ROOT + "/ai-risk",
        headers=headers,
        json=questionnaire("adapted_questionnaire"),
    )
    assert response.status_code == 503
    assert "temporarily unavailable" in response.json()["detail"]
    assert client.get(ROOT + "/research-history", headers=headers).json() == []
    model._load_model_bundle.cache_clear()


def test_ai_risk_and_research_history_routes_are_classified():
    inference = classify_route(ROOT + "/ai-risk")
    history = classify_route(ROOT + "/research-history")
    assert (inference.service, inference.group, inference.resource_type) == (
        "diabetes_transfer_nami", "inference", "model",
    )
    assert (history.service, history.group, history.resource_type) == (
        "diabetes_research_history", "history", "research_assessment",
    )


def test_real_checkpoint_determinism_missingness_and_additive_reconstruction():
    pytest.importorskip("torch", reason="Transfer-NAMI needs torch; not installed in the light test setup")
    from services.transfer_nami import (
        CHECKPOINT_PATH,
        EXPECTED_CATEGORIES,
        FEATURE_NAMES_PATH,
        PREPROCESSOR_PATH,
        _load_model_bundle,
        _transform_features,
        infer_transfer_nami,
    )

    if not all(path.is_file() for path in (CHECKPOINT_PATH, PREPROCESSOR_PATH, FEATURE_NAMES_PATH)):
        pytest.skip("Transfer-NAMI model artifacts are not installed.")
    _load_model_bundle.cache_clear()
    original = TransferNAMIInput.model_validate(questionnaire()).to_model_features()
    first = infer_transfer_nami(original, "original_brfss")
    second = infer_transfer_nami(original, "original_brfss")
    assert first["screening_score"] == second["screening_score"]
    assert first["threshold"] == 0.665
    assert first["above_threshold"] is (first["screening_score"] >= 0.665)
    assert first["score_type"] == "raw_sigmoid_model_output"
    assert first["confirmed"] is False
    assert len(first["contributions"]) == 173
    assert sum(item["kind"] == "main" for item in first["contributions"]) == 107
    assert sum(item["kind"] == "interaction" for item in first["contributions"]) == 66
    assert first["base_logit"] + sum(
        item["contribution"] for item in first["contributions"]
    ) == pytest.approx(first["model_logit"], abs=1e-5)
    assert 0 <= first["screening_score"] <= 1

    adapted_input = TransferNAMIInput.model_validate(
        questionnaire("adapted_questionnaire")
    ).to_model_features()
    adapted = infer_transfer_nami(adapted_input, "adapted_questionnaire")
    assert adapted["threshold"] is None
    assert adapted["above_threshold"] is None
    assert adapted["status"] == "Experimental AI assessment"
    assert adapted["explanation"] == (
        "Experimental AI assessment. This result is not a medical diagnosis."
    )
    assert np.isfinite(adapted["screening_score"])

    bundle = _load_model_bundle()
    assert (len(bundle.raw_features), len(bundle.feature_names), len(bundle.pairs)) == (19, 107, 66)
    transformed = _transform_features(original, bundle)[0]
    for feature in EXPECTED_CATEGORIES:
        encoded_name = f"{feature}_{original[feature]}"
        assert transformed[bundle.feature_names.index(encoded_name)] == 1

    missing = dict(adapted_input)
    missing.update({"income": None, "education": None, "race": None, "state": None})
    transformed_missing = _transform_features(missing, bundle)[0]
    assert transformed_missing.shape == (107,)
    for feature in ("income", "education"):
        missing_name = f"{feature}_missing"
        assert transformed_missing[bundle.feature_names.index(missing_name)] == 1
    for feature in ("race", "state"):
        encoded_group = [
            index for index, name in enumerate(bundle.feature_names)
            if name.startswith(f"{feature}_")
        ]
        assert encoded_group
        assert sum(transformed_missing[index] for index in encoded_group) == 0

    unknown_state = dict(original)
    unknown_state["state"] = 3
    transformed_unknown = _transform_features(unknown_state, bundle)[0]
    assert transformed_unknown.shape == (107,)
    state_group = [
        index for index, name in enumerate(bundle.feature_names)
        if name.startswith("state_")
    ]
    assert sum(transformed_unknown[index] for index in state_group) == 0


def test_real_checkpoint_synthetic_mapping_sensitivity():
    pytest.importorskip("torch", reason="Transfer-NAMI needs torch; not installed in the light test setup")
    from services.transfer_nami import (
        CHECKPOINT_PATH,
        FEATURE_NAMES_PATH,
        PREPROCESSOR_PATH,
        infer_transfer_nami,
    )

    if not all(path.is_file() for path in (CHECKPOINT_PATH, PREPROCESSOR_PATH, FEATURE_NAMES_PATH)):
        pytest.skip("Transfer-NAMI model artifacts are not installed.")
    baseline = TransferNAMIInput.model_validate(
        questionnaire("adapted_questionnaire")
    ).to_model_features()
    baseline["bmi"] = 27.543
    baseline["income"] = 5
    baseline["race"] = 1
    baseline["state"] = 1
    base_score = infer_transfer_nami(baseline, "adapted_questionnaire")["screening_score"]

    scenarios = []
    for feature in ("income", "education", "race", "state"):
        changed = dict(baseline)
        changed[feature] = None
        scenarios.append(changed)
    for feature in ("male", "smoke", "exercise"):
        changed = dict(baseline)
        changed[feature] = 1 - int(changed[feature])
        scenarios.append(changed)
    bmi_rounded = dict(baseline)
    bmi_rounded["bmi"] = round(float(bmi_rounded["bmi"]), 2)
    scenarios.append(bmi_rounded)
    age_exact_instead_of_midpoint = dict(baseline)
    age_exact_instead_of_midpoint["age_mid"] = 43
    scenarios.append(age_exact_instead_of_midpoint)

    for scenario in scenarios:
        result = infer_transfer_nami(scenario, "adapted_questionnaire")
        delta = abs(result["screening_score"] - base_score)
        assert np.isfinite(result["screening_score"])
        assert np.isfinite(delta)
