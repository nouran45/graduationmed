# Diabetes Health Center

## Run the local Windows demo

The following commands use the existing project environments. The demo server provides an isolated in-memory database and synthetic accounts. Its diabetes v2 routes run the actual extraction, interpretation and CDC scoring services. Restarting the demo clears its records. Other models in the demo server use existing stubs.

Open PowerShell in the backend directory.

```powershell
Set-Location D:\GRADPROJECT1\graduationmed\backend
..\.venv-p3\Scripts\python.exe demo_server.py
```

In a second PowerShell window, launch the frontend.

```powershell
Set-Location D:\GRADPROJECT1\graduationmed\frontend
$env:NEXT_PUBLIC_API_BASE_URL = 'http://127.0.0.1:8000'
npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
```

Open [local login](http://127.0.0.1:3000/login), use the synthetic patient account printed by the demo server, then open the [Diabetes Health Center](http://127.0.0.1:3000/diabetes-prediction). Use Ctrl+C in each window to stop.

## Set up OCR in another Python environment

The existing .venv-p3 environment already has the two wheels and both language files. On a fresh supported Windows installation run the following from the backend directory after installing the existing backend dependencies. On other operating systems the Tesseract binding may require the platform Tesseract and Leptonica development libraries.

```powershell
..\.venv-p3\Scripts\python.exe -m pip install tesserocr==2.13.0 pypdfium2==5.15.2
$ocrDirectory = New-Item -Force -ItemType Directory ..\.venv-p3\share\tessdata
foreach ($language in 'eng','ara') {
    Invoke-WebRequest "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/$language.traineddata" -OutFile (Join-Path $ocrDirectory.FullName "$language.traineddata")
}
Get-FileHash (Join-Path $ocrDirectory.FullName '*.traineddata')
```

Tested SHA-256 values are 7D4322BD2A7749724879683FC3912CB542F19906C83BCC1A52132556427170B2 for English and E3206D3DC87FD50C24A0FB9F01838615911D25168F4E64415244B67D2BB3E729 for Arabic. Set TESSDATA_PREFIX if the deployment uses a different language directory. Extraction runs offline.

## API and storage

All assessment and history routes require the existing bearer session.

| Method | Path | Operation |
|---|---|---|
| POST | /v2/assessments/diabetes/extract | Accept multipart file, read up to 6 MB and return editable source lines |
| POST | /v2/assessments/diabetes/laboratory | Validate confirmed values, interpret independent measurements and save |
| POST | /v2/assessments/diabetes/risk | Calculate BMI, return the CDC score breakdown and save |
| POST | /v2/assessments/diabetes/ai-risk | Run experimental Transfer-NAMI inference when explicitly enabled; save to research history only |
| GET | /v2/assessments/diabetes/history | Return the signed-in patient’s saved assessments and legacy status |
| GET | /v2/assessments/diabetes/research-history | Return only the signed-in patient’s Transfer-NAMI research results |

Original documents go through the multipart handler and a time-limited local worker. The upload handle closes after reading. The application does not archive originals, OCR pages or source lines. A preview remains in the browser until the selected file is released or the page closes. Confirmed answers, measurements, method, version and results are retained under the existing patient history policy. Uploaded provenance means the patient confirmed values in the upload workflow. It does not establish authenticity of the document. No database migration is required.

The retired endpoint returns HTTP 410 to authenticated users submitting the legacy clinical contract. Legacy records remain stored. Read paths mark their results unverified.

## Experimental Transfer-NAMI research pathway

The Centered Temporal Transfer-NAMI artifacts are loaded separately from `backend/diabetes_model/`:

- `backend/ml_models/diabetes/centered_transfer_nami.pt`
- `backend/ml_models/diabetes/diabetes_preprocessor.joblib`
- `backend/ml_models/diabetes/preprocessed_feature_names.csv`

The checkpoint supplies the 19 raw field order, 107 transformed feature order, 66 interaction pairs, and model configuration. The service validates these against the fitted preprocessor and feature-name CSV before loading weights. Checkpoint loading uses the safe PyTorch loader when supported; older project PyTorch versions use the fixed repository checkpoint path. The fitted imputer is preserved: numeric median statistics are `[47, 27.37, 2, 0, 0]`, binary most-frequent values are `[0, 0, 0, 0, 1, 0, 0, 1, 1]`, and categorical values are filled with `"missing"`. Its OneHotEncoder uses `handle_unknown="ignore"` and produces 107 dense values. The fitted income and education encoders include a `"missing"` category; race and state do not, so missing race/state values become all-zero groups. An unseen geographic category is also all-zero. These encodings preserve shape, but are not evidence of neutral or valid adapted predictions.

The fitted encoder stores categorical codes as strings. Inference converts validated categorical codes to strings before preprocessing, so known codes activate their fitted one-hot columns; missing and unknown values remain missing/ignored rather than being coerced into invented categories. A checkpoint smoke test verifies active known categories and the 107-column shape for missing and unknown categories.

The patient-facing questionnaire uses only the adapted mode: age, height, weight, health, lifestyle, and optional education. Income, race, and state are passed as missing. It displays an experimental model score and health-related feature names, not a clinically validated probability or diagnosis. Original BRFSS inference remains available internally for reproducibility and automated tests; it accepts complete BRFSS-compatible profiles and preserves the original `0.665` threshold. Its input mappings remain provisional because the historical training harmonization notebook is unavailable.

Both inference modes derive BMI as `weight_kg / height_m²`, derive obesity using the provisional BRFSS BMI `>= 30` convention, and derive the CDC BRFSS five-year age group from age 18–64. `age_mid` is the midpoint of the age band (18–24 → 21; 25–29 → 27; then five-year midpoints through 60–64 → 62). Binary yes/no answers provisionally map to 1/0, and male/female maps to 1/0. These mappings must be revisited if the original training notebook becomes available.

The confirmed thesis target is self-reported diagnosed diabetes status, not future diabetes incidence. The checkpoint does not encode the exact target field, positive-class convention, exclusions, or historical handling of gestational diabetes and prediabetes. The displayed sigmoid output is not calibrated and is not presented as a clinical probability. The `0.665` threshold is used only for internal Original BRFSS research inference.

For each inference the API returns all 107 centered main-effect and 66 centered interaction contributions. They add with the model base logit to reconstruct the model logit; the interface shows the largest contributions only. They are model-behavior explanations, not causal findings or clinical advice.

Results are stored in the separate `diabetes_research_assessments` collection without questionnaire answers. They are available only through the authenticated research-history route and are excluded from clinical assessment history and the patient dashboard. The endpoint requires no activation environment variable; it is available when the required model artifacts and inference dependencies are installed. Missing or invalid artifacts produce a controlled unavailable response. Availability does not authorize clinical use.

The checkpoint configuration records BRFSS 2016–2022 training years and 2023 test/transfer-test year. Original BRFSS datasets are not present locally in verified harmonized form, so performance evaluation and missing-demographic sensitivity on held-out records remain pending. A deterministic synthetic-only sensitivity probe is available:

```powershell
Set-Location D:\GRADPROJECT1\graduationmed\backend
.\venv\Scripts\python.exe -m scripts.transfer_nami_sensitivity
```

It varies demographic missingness, one-hot unknown geography, provisional binary directions, BMI rounding, and exact-age versus age-midpoint encoding. These probes quantify score sensitivity for one synthetic profile only; they are not population evaluation or validation.

After correcting categorical code conversion and missing-value handling to match the fitted encoder, the synthetic profile's absolute raw-output deltas were: missing income `0.009013`, education `0.001017`, race `0.039735`, or state `0.044320`; flipping the provisional male, smoking, or exercise direction changed the output by `0.046398`, `0.003163`, or `0.042177`, respectively. Using exact age instead of the age-group midpoint changed it by `0.013465`; rounding BMI to two decimals changed it by `0.000010`. An unknown state code had the same output as missing state because the fitted race/state encoders do not include a `"missing"` category and `handle_unknown="ignore"` creates all-zero groups. These are sensitivity checks, not evidence that any mapping is historically correct or clinically valid.

## Verification

```powershell
Set-Location D:\GRADPROJECT1\graduationmed\backend
..\.venv-p3\Scripts\python.exe -m pytest tests -q
Set-Location ..\frontend
.\node_modules\.bin\tsc.cmd --noEmit --incremental false
npm.cmd run lint
npm.cmd run build
```

The clinical rules use the original submitted units for threshold comparisons. Converted values are for display. The CDC BMI threshold uses the unrounded BMI. The authenticated profile currently exposes names and roles, so the form requests clinical inputs directly. OCR is line-based. Side-by-side panels, unlabelled dates, low-contrast photographs and handwriting require manual review. The tests exercise synthetic documents and do not measure sensitivity or specificity in a patient population.

Clinical references are the [ADA Standards of Care 2026, section 2](https://doi.org/10.2337/dc26-s002), [CDC screening test scoring](https://www.cdc.gov/diabetes/widgets/risktest/how-your-test-is-scored.html), and [NGSP HbA1c conversion](https://ngsp.org/ifccngsp.asp).
