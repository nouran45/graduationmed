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

All four routes require the existing bearer session.

| Method | Path | Operation |
|---|---|---|
| POST | /v2/assessments/diabetes/extract | Accept multipart file, read up to 6 MB and return editable source lines |
| POST | /v2/assessments/diabetes/laboratory | Validate confirmed values, interpret independent measurements and save |
| POST | /v2/assessments/diabetes/risk | Calculate BMI, return the CDC score breakdown and save |
| GET | /v2/assessments/diabetes/history | Return the signed-in patient’s saved assessments and legacy status |

Original documents go through the multipart handler and a time-limited local worker. The upload handle closes after reading. The application does not archive originals, OCR pages or source lines. A preview remains in the browser until the selected file is released or the page closes. Confirmed answers, measurements, method, version and results are retained under the existing patient history policy. Uploaded provenance means the patient confirmed values in the upload workflow. It does not establish authenticity of the document. No database migration is required.

The retired endpoint returns HTTP 410 to authenticated users submitting the legacy clinical contract. Legacy records remain stored. Read paths mark their results unverified.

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
