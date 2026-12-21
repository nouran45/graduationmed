"""Reproducible, synthetic-only sensitivity probes for Transfer-NAMI mappings."""
from __future__ import annotations

import json

from services.transfer_nami import infer_transfer_nami


BASELINE = {
    "age_mid": 42,
    "bmi": 27.543,
    "genhlth": 3,
    "mental_days": 2,
    "physical_days": 1,
    "male": 1,
    "obese": 0,
    "smoke": 0,
    "vape": 0,
    "exercise": 1,
    "high_bp": 0,
    "high_chol": 1,
    "married": 0,
    "alcohol_any": 0,
    "age_group": 5,
    "income": 5,
    "education": 4,
    "race": 1,
    "state": 1,
}


def main() -> None:
    baseline_score = infer_transfer_nami(
        dict(BASELINE), "adapted_questionnaire"
    )["screening_score"]
    scenarios = {
        "baseline": dict(BASELINE),
        "income_missing": {**BASELINE, "income": None},
        "education_missing": {**BASELINE, "education": None},
        "race_missing": {**BASELINE, "race": None},
        "state_missing": {**BASELINE, "state": None},
        "unknown_state_code": {**BASELINE, "state": 3},
        "male_binary_flipped": {**BASELINE, "male": 0},
        "smoking_binary_flipped": {**BASELINE, "smoke": 1},
        "exercise_binary_flipped": {**BASELINE, "exercise": 0},
        "bmi_rounded_to_two_decimals": {**BASELINE, "bmi": round(BASELINE["bmi"], 2)},
        "age_exact_instead_of_group_midpoint": {**BASELINE, "age_mid": 43},
    }

    results = {}
    for name, profile in scenarios.items():
        score = infer_transfer_nami(profile, "adapted_questionnaire")["screening_score"]
        results[name] = {
            "raw_model_output": score,
            "absolute_delta_from_baseline": abs(score - baseline_score),
        }
    print(json.dumps(results, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
