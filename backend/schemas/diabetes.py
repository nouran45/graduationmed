"""Versioned response contracts shared by the diabetes routes."""
from datetime import datetime
from typing import Literal
from pydantic import Field
from services.diabetes_screening import Input, Measurement

class Finding(Measurement):
    interpretation: str
    converted_value: float
    converted_unit: Literal["%", "mg/dL"]
    attention: str | None = None
    screening_range: str | None = None

class AssessmentResult(Input):
    schema_version: Literal["legacy", "diabetes-v2"]
    status: str
    explanation: str | None = None
    method: Literal["manual","uploaded","questionnaire"] | None = None
    guideline: str | None = None
    confirmed: bool | None = None
    score: int | None = None
    threshold: int | None = None
    bmi: float | None = None
    contributions: dict[str,int] | None = None
    measurements: list[Finding] | None = None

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
