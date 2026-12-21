from datetime import datetime, timezone

from services.prescription_service import prescriptions_collection


SUMMARY_KEYS = {
    "prescription_id",
    "status",
    "ocr_status",
    "file",
    "created_at",
}


def seed_prescription(patient_id, prescription_id, **overrides):
    record = {
        "prescription_id": prescription_id,
        "patient_id": str(patient_id),
        "branch_id": "test_branch",
        "status": "pending_review",
        "ocr_status": "draft_ready",
        "file": {
            "original_name": "prescription.pdf",
            "content_type": "application/pdf",
            "size_bytes": 2048,
        },
        "ocr_items": [],
        "reviewed_items": [],
        "created_at": datetime(2026, 12, 20, 10, 0),
        "updated_at": datetime(2026, 12, 20, 10, 0),
        "storage_path": "/private/prescription.pdf",
    }

    record.update(overrides)
    prescriptions_collection.insert_one(record)
    return record


def test_summary_returns_real_metadata(client, make_user):
    headers, patient_id = make_user("summary@example.com")

    seed_prescription(patient_id, "rx_summary")

    response = client.get("/api/prescriptions", headers=headers)

    assert response.status_code == 200, response.text

    rows = response.json()
    assert len(rows) == 1

    row = rows[0]

    assert set(row) == SUMMARY_KEYS
    assert row["prescription_id"] == "rx_summary"
    assert row["status"] == "pending_review"
    assert row["ocr_status"] == "draft_ready"

    assert row["file"] == {
        "original_name": "prescription.pdf",
        "content_type": "application/pdf",
        "size_bytes": 2048,
    }

    assert "ocr_items" not in row
    assert "reviewed_items" not in row
    assert "storage_path" not in row
    assert "patient_id" not in row
    assert "branch_id" not in row


def test_summary_handles_missing_legacy_metadata(client, make_user):
    headers, patient_id = make_user("legacy@example.com")

    seed_prescription(
        patient_id,
        "rx_legacy",
        file={"original_name": "legacy.pdf"},
    )

    response = client.get("/api/prescriptions", headers=headers)

    assert response.status_code == 200, response.text

    row = response.json()[0]

    assert row["file"]["original_name"] == "legacy.pdf"
    assert row["file"]["size_bytes"] is None
    assert row["file"]["content_type"] is None


def test_summary_preserves_utc_timestamp(client, make_user):
    headers, patient_id = make_user("timestamp@example.com")

    seed_prescription(patient_id, "rx_timestamp")

    response = client.get("/api/prescriptions", headers=headers)

    assert response.status_code == 200, response.text

    timestamp = response.json()[0]["created_at"]

    parsed = datetime.fromisoformat(
        timestamp.replace("Z", "+00:00")
    )

    assert parsed.tzinfo is not None
    assert parsed == datetime(
        2026, 12, 20, 10, 0, tzinfo=timezone.utc
    )


def test_summary_suppresses_legacy_fake_ocr(client, make_user):
    headers, patient_id = make_user("placeholder@example.com")

    seed_prescription(
        patient_id,
        "rx_placeholder",
        ocr_items=[
            {
                "raw_text": "Amoxcillin 500 mg cap three times daily",
                "extracted_name": "Amoxcillin",
                "confidence": 0.78,
            }
        ],
    )

    response = client.get("/api/prescriptions", headers=headers)

    assert response.status_code == 200, response.text

    row = response.json()[0]

    assert row["ocr_status"] == "not_started"
    assert "ocr_items" not in row


def test_summary_preserves_real_ocr_status(client, make_user):
    headers, patient_id = make_user("realocr@example.com")

    seed_prescription(
        patient_id,
        "rx_real",
        ocr_items=[
            {
                "raw_text": "Test OCR line",
                "extracted_name": None,
                "confidence": None,
            }
        ],
    )

    response = client.get("/api/prescriptions", headers=headers)

    assert response.status_code == 200, response.text

    row = response.json()[0]

    assert row["ocr_status"] == "draft_ready"
    assert "ocr_items" not in row


def test_summary_requires_authentication(client):
    response = client.get("/api/prescriptions")

    assert response.status_code == 401


def test_summary_isolates_patients(client, make_user):
    headers_a, patient_a = make_user("patienta@example.com")
    headers_b, patient_b = make_user("patientb@example.com")

    seed_prescription(patient_a, "rx_patient_a")
    seed_prescription(patient_b, "rx_patient_b")

    response_a = client.get("/api/prescriptions", headers=headers_a)
    response_b = client.get("/api/prescriptions", headers=headers_b)

    assert response_a.status_code == 200
    assert response_b.status_code == 200

    assert [
        row["prescription_id"] for row in response_a.json()
    ] == ["rx_patient_a"]

    assert [
        row["prescription_id"] for row in response_b.json()
    ] == ["rx_patient_b"]


def test_summary_preserves_sorting_and_limit(client, make_user):
    headers, patient_id = make_user("sorting@example.com")

    for i in range(25):
        seed_prescription(
            patient_id,
            f"rx_{i:02d}",
            created_at=datetime(2026, 12, 20, i // 60, i % 60),
        )

    response = client.get("/api/prescriptions", headers=headers)

    assert response.status_code == 200, response.text

    rows = response.json()

    assert len(rows) == 20
    assert rows[0]["prescription_id"] == "rx_24"
    assert rows[-1]["prescription_id"] == "rx_05"
