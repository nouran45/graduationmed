"""Versioned response contracts shared by the diabetes routes."""
from datetime import datetime
from typing import Literal
from pydantic import Field, StrictBool, StrictInt, field_validator, model_validator
from services.diabetes_screening import Input, Measurement

class Finding(Measurement):
    interpretation: str
    converted_value: float
    converted_unit: Literal["%", "mg/dL"]
    attention: str | None = None
    screening_range: str | None = None


class FeatureContribution(Input):
    features: list[str]
    contribution: float
    kind: Literal["main", "interaction"] | None = None


class AssessmentResult(Input):
    schema_version: Literal["legacy", "diabetes-v2"]
    status: str
    explanation: str | None = None
    method: Literal["manual","uploaded","questionnaire","transfer_nami"] | None = None
    guideline: str | None = None
    confirmed: bool | None = None
    score: int | None = None
    threshold: int | float | None = None
    bmi: float | None = None
    contributions: dict[str,int] | list[FeatureContribution] | None = None
    measurements: list[Finding] | None = None
    assessment_type: Literal["laboratory", "cdc-risk", "experimental-ai"] | None = None
    model_name: str | None = None
    screening_score: float | None = None
    above_threshold: bool | None = None
    research_mode: Literal["original_brfss", "adapted_questionnaire"] | None = None
    score_type: Literal["raw_sigmoid_model_output"] | None = None
    model_logit: float | None = None
    base_logit: float | None = None


_BRFSS_INCOME_CODES = frozenset({1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 77, 99})
_BRFSS_EDUCATION_CODES = frozenset({1, 2, 3, 4, 5, 6, 9})
_BRFSS_RACE_CODES = frozenset({1, 2, 3, 4, 5, 6, 9})
_BRFSS_STATE_CODES = frozenset({
    1, 2, 4, 5, 6, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21,
    22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38,
    39, 40, 41, 42, 44, 45, 46, 47, 48, 49, 50, 51, 53, 54, 55, 56, 66,
    72, 78,
})


class TransferNAMIInput(Input):
    """Human-readable research questionnaire; raw model fields are derived below."""

    research_mode: Literal["original_brfss", "adapted_questionnaire"]
    age: StrictInt = Field(ge=18, le=64)
    height_cm: float = Field(ge=100, le=230)
    weight_kg: float = Field(ge=20, le=350)
    genhlth: StrictInt = Field(ge=1, le=5)
    mental_days: StrictInt = Field(ge=0, le=30)
    physical_days: StrictInt = Field(ge=0, le=30)
    sex: Literal["male", "female"] | None
    smoke: StrictBool | None
    vape: StrictBool | None
    exercise: StrictBool | None
    high_bp: StrictBool | None
    high_chol: StrictBool | None
    married: StrictBool | None
    alcohol_any: StrictBool | None
    income: StrictInt | None = None
    education: StrictInt | None = None
    race: StrictInt | None = None
    state: StrictInt | None = None

    @field_validator("income")
    @classmethod
    def income_code(cls, value: int | None) -> int | None:
        if value is not None and value not in _BRFSS_INCOME_CODES:
            raise ValueError("Income code is not present in the fitted BRFSS categories.")
        return value

    @field_validator("education")
    @classmethod
    def education_code(cls, value: int | None) -> int | None:
        if value is not None and value not in _BRFSS_EDUCATION_CODES:
            raise ValueError("Education code is not present in the fitted BRFSS categories.")
        return value

    @field_validator("race")
    @classmethod
    def race_code(cls, value: int | None) -> int | None:
        if value is not None and value not in _BRFSS_RACE_CODES:
            raise ValueError("Race code is not present in the fitted BRFSS categories.")
        return value

    @field_validator("state")
    @classmethod
    def state_code(cls, value: int | None) -> int | None:
        if value is not None and value not in _BRFSS_STATE_CODES:
            raise ValueError("State code is not present in the fitted BRFSS categories.")
        return value

    @model_validator(mode="after")
    def mode_fields_match(self):
        demographic_values = (self.income, self.education, self.race, self.state)
        if self.research_mode == "adapted_questionnaire":
            if any(value is not None for value in (self.income, self.race, self.state)):
                raise ValueError("Income, race and state are unsupported in adapted mode.")
        elif any(value is None for value in demographic_values) or self.sex is None or any(
            value is None
            for value in (
                self.smoke, self.vape, self.exercise, self.high_bp,
                self.high_chol, self.married, self.alcohol_any,
            )
        ):
            raise ValueError("Original BRFSS mode requires a complete profile.")
        return self

    def to_model_features(self) -> dict[str, int | float | None]:
        age_bands = (
            (18, 24, 1, 21), (25, 29, 2, 27), (30, 34, 3, 32),
            (35, 39, 4, 37), (40, 44, 5, 42), (45, 49, 6, 47),
            (50, 54, 7, 52), (55, 59, 8, 57), (60, 64, 9, 62),
        )
        age_group, age_mid = next(
            (code, midpoint)
            for lower, upper, code, midpoint in age_bands
            if lower <= self.age <= upper
        )
        bmi = self.weight_kg / ((self.height_cm / 100) ** 2)

        def binary(value: bool | None) -> int | None:
            return None if value is None else int(value)

        return {
            "age_mid": age_mid,
            "bmi": bmi,
            "genhlth": self.genhlth,
            "mental_days": self.mental_days,
            "physical_days": self.physical_days,
            "male": None if self.sex is None else int(self.sex == "male"),
            "obese": int(bmi >= 30),
            "smoke": binary(self.smoke),
            "vape": binary(self.vape),
            "exercise": binary(self.exercise),
            "high_bp": binary(self.high_bp),
            "high_chol": binary(self.high_chol),
            "married": binary(self.married),
            "alcohol_any": binary(self.alcohol_any),
            "age_group": age_group,
            "income": self.income,
            "education": self.education,
            "race": self.race,
            "state": self.state,
        }


class AssessmentReport(Input):
    id: str
    date: datetime | None
    result: AssessmentResult

class ExtractedRow(Input):
    test: Literal["a1c","plasma_glucose"]
    value: float | None
    unit: Literal["%","mmol/mol","mg/dL","mmol/L"] | None
    context: Literal["unknown","ogtt_75g_2h","random","fasting_8h"]
    date: str | None
    page: int = Field(ge=1,le=6)
    evidence: str
    reference_range: str | None
    review_required: Literal[True]
    ocr_quality: int | None
    duplicate: bool

class Extraction(Input):
    confirmed: Literal[False]
    measurements: list[ExtractedRow]
