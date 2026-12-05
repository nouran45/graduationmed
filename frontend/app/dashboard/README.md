# Patient dashboard

The overview pairs the screening map with Sage and the three latest assessments. The sidebar opens the full map, searchable assessment history, record calendar and activity, medical documents, prescriptions, and saved cart. The daily check-in lasts for the current visit.

## Data and presentation

The overview uses the authenticated profile and dashboard history. Selecting a category shows its newest saved assessment. The dedicated map also lists earlier matching records. Record details show the submitted values and recommendations available from the service. The four assessment entry points work when history is empty.

Sage uses a front-facing Three.js relief mesh textured with the red-panda portrait. Weighted regions animate the head, muzzle, eyelids, chest and tail. The latest supported record per type from the past 30 days supplies the explicitly recorded risk label. An elevated label selects the gentle pose. All-low recent labels select the encouraging pose. Missing or ambiguous information gives a neutral pose. “Why this pose?” links to the relevant saved records. The check-in and the greeting are independent of the screening response. A consistent recognized sex or gender value in supported inputs can set a subtle scarf variation. Missing or conflicting values use the default scarf.

Animation runs while visible, at approximately 30 frames per second with a 1.5 pixel-ratio cap. Pause and reduced motion suspend animation. A WebP portrait is available during loading and WebGL failure. The original human GLB remains in the model library.

Prescription upload and ID lookup use existing services. The cart uses the existing pharmacy integration. Placed-order history and a patient prescription list require backend support. Medical documents use the existing medical-records request and show an unavailable state when that endpoint is absent. Production reads authenticated responses. Synthetic fixtures live under docs/dashboard-review.

## Launch

For ordinary development, start the project's configured local backend and run npm run dev from frontend. Open /dashboard using a local test account.

For the isolated, labelled review, run the following from frontend in PowerShell.

```powershell
$env:NEXT_PUBLIC_API_BASE_URL='http://127.0.0.1:48765'
npm.cmd run dev -- --hostname 127.0.0.1 --port 4327
```

In another terminal from the repository root, run node docs/dashboard-review/preview.mjs and open http://127.0.0.1:4318/dashboard. The preview serves synthetic assessment data and a synthetic profile. It requires no login. Stop both processes with Ctrl+C.

## Validation

From frontend, run npm.cmd run build and node node_modules/typescript/bin/tsc --noEmit --incremental false. The repository build configuration skips type validation, so the independent check is required. From backend, run ../.venv-p3/Scripts/python.exe -m pytest -q tests.

The browser checks in docs/dashboard-review/check.cjs use an isolated browser with intercepted API responses. Start the local frontend on port 4327, set PLAYWRIGHT_MODULE to an existing Playwright installation and CHROMIUM_PATH to your Chromium executable, then run node docs/dashboard-review/check.cjs from the repository root. The script captures the desktop, tablet and mobile screenshots in that directory.

## Files in the redesign

| Area | Files |
| --- | --- |
| Dashboard shell, pages and styles | Dashboard.tsx, Overview.tsx, ActivityHistory.tsx, MedicalRecords.tsx, RecordDialog.tsx, dashboard.module.css, studio.module.css, activity/page.tsx, screenings/page.tsx, medical-history/page.tsx and this README in frontend/app/dashboard |
| 3D companion | Companion.tsx and red-panda.ts in frontend/components/patient-dashboard |
| Artwork | screening-atlas.webp, blood-atlas.webp, pancreas-atlas.webp and sage-poster.webp in frontend/public/models |
| Visual review | preview.mjs, check.cjs, desktop.png, tablet.png and mobile.png in docs/dashboard-review |
