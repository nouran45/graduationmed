"""Adult screening rules. Thresholds are compared in the submitted unit (ADA 2026, tables 2.1–2.2)."""
from datetime import date as CalendarDate
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, StrictBool, model_validator

class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

class Eligibility(Input):
    adult: StrictBool
    pregnant: StrictBool
    diagnosed: StrictBool
    confirmed: Literal[True]

class Measurement(Input):
    test: Literal["a1c", "plasma_glucose"]
    value: float = Field(gt=0)
    unit: Literal["%", "mmol/mol", "mg/dL", "mmol/L"]
    date: CalendarDate | None = None
    context: Literal["unknown", "fasting_8h", "random", "ogtt_75g_2h"]

    @model_validator(mode="after")
    def check_units(self):
        if (self.test == "a1c") != (self.unit in {"%", "mmol/mol"}):
            raise ValueError("Unit does not match the measurement.")
        if self.date and self.date > CalendarDate.today():
            raise ValueError("Test date is in the future.")
        if self.test == "a1c" and self.unit == "%" and self.value > 100:
            raise ValueError("Invalid HbA1c percentage.")
        return self

class Laboratory(Eligibility):
    method: Literal["manual", "uploaded"]
    a1c_reliable: Literal["yes", "no", "unknown"]
    classic_symptoms: Literal["yes", "no", "unknown"] = "unknown"
    measurements: list[Measurement] = Field(min_length=1, max_length=12)

class Risk(Eligibility):
    age: int = Field(ge=18, le=120)
    sex: Literal["male", "female"]
    height_cm: float = Field(gt=0, le=300)
    weight_kg: float = Field(gt=0, le=700)
    asian: StrictBool
    family: StrictBool
    high_bp: StrictBool
    active: StrictBool
    gestational: StrictBool | None = None

    @model_validator(mode="after")
    def conditional_question(self):
        if (self.sex == "female") != (self.gestational is not None):
            raise ValueError("Answer the gestational diabetes question when applicable.")
        return self

def eligible(data):
    return data.adult and not data.pregnant and not data.diagnosed

def score(data: Risk):
    if not eligible(data):
        return {"status":"Clinical review needed", "explanation":"This adult screening test does not apply during pregnancy or to previously diagnosed diabetes."}
    bmi = data.weight_kg * 10000 / data.height_cm ** 2
    factors = {
        "Age":sum(data.age >= n for n in (40,50,60)),
        "BMI":sum(bmi >= n for n in (23 if data.asian else 25,30,40)),
        "Sex and gestational history":int(data.sex=="male" or bool(data.gestational)),
        "Parent or sibling with diabetes":int(data.family),
        "High blood pressure":int(data.high_bp),
        "Physical inactivity":int(not data.active),
    }
    total=sum(factors.values())
    return {"status":"At or above screening threshold" if total>=5 else "Below screening threshold",
            "score":total,"threshold":5,"bmi":round(bmi,2),"contributions":factors,
            "explanation":"Discuss a blood test with your clinician." if total>=5 else "This score cannot rule out diabetes. Discuss symptoms or concerns with your clinician."}

def finding(m, data):
    a1c=m.test=="a1c"
    conventional = (m.value*0.09148+2.152 if m.unit=="mmol/mol" else m.value*18.01559 if m.unit=="mmol/L" else m.value)
    result={**m.model_dump(mode="json"),"converted_value":round(conventional,3),"converted_unit":"%" if a1c else "mg/dL"}
    if not a1c and conventional < 70:
        label="Low glucose — seek prompt medical advice"
    elif not eligible(data) or (a1c and data.a1c_reliable!="yes"):
        label="Clinical review needed"
    elif not a1c and m.context in ("unknown","random"):
        label="Abnormal result requiring medical review" if m.value >= (11.1 if m.unit=="mmol/L" else 200) else "Insufficient information for interpretation"
    else:
        limits={"%":(5.7,6.5),"mmol/mol":(39,48),"mg/dL":(100,126),"mmol/L":(5.6,7.0)}
        if m.context=="ogtt_75g_2h" and not a1c:
            limits.update({"mg/dL":(140,200),"mmol/L":(7.8,11.1)})
        lower,upper=limits[m.unit]
        result["screening_range"] = f"Prediabetes screening threshold {lower:g} {m.unit}; diabetes screening threshold {upper:g} {m.unit}."
        label="Within diabetes screening range" if m.value>=upper else "Within prediabetes screening range" if m.value>=lower else "Below prediabetes screening threshold"
    if not a1c and m.context=="random" and m.value >= (11.1 if m.unit=="mmol/L" else 200):
        result["attention"]="Random glucose in this range with classic symptoms (e.g. excessive thirst or frequent urination) needs prompt clinical evaluation."
        if data.classic_symptoms=="yes":
            result["attention"]="You reported classic symptoms with elevated random glucose. Seek prompt clinical evaluation."
    result["interpretation"]=label
    if (a1c and conventional>=10) or (not a1c and conventional>=300):
        result["attention"]="Markedly elevated. Seek prompt clinical review."
    elif not a1c and conventional<54:
        result["attention"]="Very low glucose. Seek urgent medical help if this is current or you feel unwell."
    return result

def interpret(data: Laboratory):
    rows=[finding(m,data) for m in data.measurements]
    labels={m["interpretation"] for m in rows}
    return {"status":next(iter(labels)) if len(labels)==1 else "Different findings — review each measurement",
            "measurements":rows,"explanation":"A clinician should review abnormal or discordant findings and arrange confirmatory testing. Severe symptoms such as confusion or vomiting require urgent medical assessment."}
