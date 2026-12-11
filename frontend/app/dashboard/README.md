# MediCheck patient dashboard

The patient dashboard uses a shared authenticated layout and a shared dashboard-data provider. Each route has one page-level responsibility:

- `/dashboard`: compact health snapshot, latest assessments and Medi companion.
- `/dashboard/screenings`: the six screening categories (kidney, diabetes, skin, heart, anemia and bone).
- `/dashboard/assessments`: searchable saved AI assessment history and result details.
- `/dashboard/activity`: assessment calendar and monthly activity counts.
- `/dashboard/medical-history`: personal medical library combining saved laboratory measurements, pharmacy prescription records and general medical documents.
- `/dashboard/prescriptions`: pharmacy prescription upload and pharmacist-review status.
- `/dashboard/orders`: saved cart and order-centre access.

## Health summary rules

The dashboard coverage count means that a supported result exists within the last 30 days. It is not an overall health score. Heart, kidney and anemia labels use explicit saved `risk_level` values. Diabetes uses the confirmed Diabetes V2 result only. Skin and bone are shown as `Result available` when a successful saved prediction exists; the dashboard does not infer a risk level from their raw model output. Missing, failed, inconclusive or outdated results are never described as low risk.

## Medical library frontend contract

The frontend expects these authenticated backend endpoints:

- `GET /api/medical-documents` – list documents belonging to the current patient.
- `POST /api/medical-documents` – multipart upload with `file`, `title`, `document_type`, `document_date`, optional `source` and `notes`.
- `GET /api/medical-documents/{document_id}/file` – stream the original file after checking ownership.

Accepted frontend file types are PDF, JPEG, PNG and WEBP, up to 10 MB. The backend must independently validate file content and size. It must derive `patient_id` from the verified session, store files under private server-generated keys, and return 404 for records the current user does not own. Never store raw file bytes in MongoDB or expose public/guessable file URLs.

The current frontend ZIP does not contain the backend repository. Until the Medical Vault endpoints exist, the library can show existing prescription records and saved Diabetes V2 measurements, but general PDF/image uploads cannot be persisted. The supplied prescription API also has no original-file streaming route yet, so the library is wired for `GET /api/prescriptions/{prescription_id}/file` and reports a clear error until that owner-only backend route exists. The upload UI reports missing endpoints instead of pretending a file was saved.

## Verification

From the frontend root:

```bash
npm run test:dashboard
npm run typecheck
npm run build
```

For a release, test with two synthetic patient accounts: upload a document with the first account, restart the backend, confirm the file still opens for that owner, and confirm the second account receives 404 for the same document ID.
