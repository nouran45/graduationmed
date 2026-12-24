import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { ar, englishByArabic } from "../lib/i18n/translations.ts";

const source = (relativePath) => readFileSync(
  fileURLToPath(new URL(relativePath, import.meta.url)),
  "utf8",
);

const localizedFiles = [
  "../app/page.tsx",
  "../app/signup/page.tsx",
  "../app/diabetes-prediction/page.tsx",
  "../app/anemia-prediction/page.tsx",
  "../app/anemia-prediction/results/page.tsx",
  "../app/x-ray/page.tsx",
  "../app/x-ray/results/page.tsx",
  "../app/symptom-checker/page.tsx",
  "../app/symptom-checker/results/page.tsx",
  "../components/image-upload.tsx",
  "../components/x-ray-predictor.tsx",
  "../components/symptom-form.tsx",
  "../components/site-header.tsx",
  "../components/auth-state-handler.tsx",
  "../components/home-medi-guide.tsx",
  "../components/page-hero.tsx",
  "../components/diabetes/DiabetesAssessment.tsx",
  "../components/diabetes/TransferNAMIResearch.tsx",
  "../components/diabetes/MeasurementForm.tsx",
  "../components/diabetes/MedicalInformation.tsx",
  "../components/diabetes/ReportUpload.tsx",
  "../components/diabetes/AssessmentResult.tsx",
  "../components/diabetes/ui.tsx",
];

test("diabetes assessment copy has no encoding-corruption markers", () => {
  for (const relativePath of localizedFiles.slice(4)) {
    assert.doesNotMatch(source(relativePath), /\?{3,}|\uFFFD/, relativePath);
  }
});

test("restored lifestyle copy has English and Arabic dictionary entries", () => {
  assert.equal(ar.Excellent, "ممتازة");
  assert.equal(ar["No formal education"], "بدون تعليم رسمي");
  assert.equal(ar["A reassuring assessment indicator"], "مؤشر التقييم مطمئن");
  assert.equal(englishByArabic["ممتازة"], "Excellent");
  assert.equal(englishByArabic["بدون تعليم رسمي"], "No formal education");

  for (const key of [
    "Start with Symptom Checker, or choose Heart Assessment, X-ray Analysis, Kidney Assessment, Skin Checker, or Diabetes Risk Assessment.",
    "Browse medicines and compare prices from pharmacies.",
    "Sign in to see your saved assessments and health history.",
    "Show me around",
    "Checkups",
  ]) {
    assert.ok(Object.hasOwn(ar, key), `Missing translation: ${key}`);
  }
});

test("static translation calls use keys present in the global dictionary", () => {
  const missingKeys = [];
  const callPattern = /\bt\(\s*(['"])((?:\\.|(?!\1)[\s\S])*?)\1(?=\s*[,)\]])/g;

  for (const relativePath of localizedFiles) {
    for (const match of source(relativePath).matchAll(callPattern)) {
      const key = match[2].replace(/\\(['"\\])/g, "$1");
      if (!Object.hasOwn(ar, key) && !Object.hasOwn(englishByArabic, key)) {
        missingKeys.push(`${relativePath}: ${key}`);
      }
    }
  }

  assert.deepEqual(missingKeys, []);
});

test("symptom result clinical details have English and Arabic dictionary entries", () => {
  const symptomResults = source("../app/symptom-checker/results/page.tsx");
  const block = symptomResults.slice(
    symptomResults.indexOf("const CONDITION_DETAILS"),
    symptomResults.indexOf("const CANCER_TERMS"),
  );
  const values = [...block.matchAll(/"([^"\n]+)"/g)].map((match) => match[1]);
  const internalIdentifiers = new Set([
    "actinic keratosis",
    "basal cell carcinoma",
    "benign keratosis",
    "melanocytic nevus",
    "squamous cell carcinoma",
  ]);

  for (const value of values) {
    if (
      /^[A-Za-z]/.test(value)
      && !value.startsWith("http")
      && !internalIdentifiers.has(value)
    ) {
      assert.ok(Object.hasOwn(ar, value), `Missing symptom detail translation: ${value}`);
    }
  }
});
