"""Security and persistence tests for the patient medical document library."""
import json

from tests.conftest import auth, png_bytes, PDF, stored_events


def upload(client, headers, *, filename="cbc-private.png", data=None, content_type="image/png"):
    return client.post(
        "/api/medical-documents",
        headers=headers,
        data={
            "title": "Complete blood count",
            "document_type": "lab_test",
            "document_date": "2026-12-01",
            "source": "Central Lab",
            "notes": "Annual check-up",
        },
        files={"file": (filename, data if data is not None else png_bytes(), content_type)},
    )


def test_patient_can_upload_list_and_open_own_medical_document(client, monkeypatch, tmp_path):
    from services import medical_document_service as service

    monkeypatch.setattr(service, "MEDICAL_DOCUMENT_UPLOAD_ROOT", tmp_path / "medical_documents")
    owner, owner_id = auth(client, "vault-owner@example.com")

    response = upload(client, owner)
    assert response.status_code == 201, response.text
    saved = response.json()

    assert saved["document_type"] == "lab_test"
    assert saved["document_date"] == "2026-12-01"
    assert saved["original_filename"] == "cbc-private.png"
    assert saved["mime_type"] == "image/png"
    assert saved["size_bytes"] > 0
    assert "patient_id" not in saved
    assert "storage_name" not in saved
    assert "storage_path" not in saved

    listing = client.get("/api/medical-documents", headers=owner)
    assert listing.status_code == 200
    assert [row["document_id"] for row in listing.json()] == [saved["document_id"]]

    opened = client.get(f"/api/medical-documents/{saved['document_id']}/file", headers=owner)
    assert opened.status_code == 200
    assert opened.headers["content-type"] == "image/png"
    assert opened.content == png_bytes()
    assert opened.headers["cache-control"] == "private, no-store"


def test_medical_documents_are_private_and_missing_for_other_patients(client, monkeypatch, tmp_path):
    from services import medical_document_service as service

    monkeypatch.setattr(service, "MEDICAL_DOCUMENT_UPLOAD_ROOT", tmp_path / "medical_documents")
    owner, _ = auth(client, "vault-owner-2@example.com")
    other, _ = auth(client, "vault-other@example.com")

    response = upload(client, owner)
    assert response.status_code == 201, response.text
    document_id = response.json()["document_id"]

    assert client.get("/api/medical-documents", headers=other).json() == []
    assert client.get(f"/api/medical-documents/{document_id}/file", headers=other).status_code == 404
    assert client.delete(f"/api/medical-documents/{document_id}", headers=other).status_code == 404


def test_invalid_file_content_is_rejected_even_when_client_claims_pdf(client, monkeypatch, tmp_path):
    from services import medical_document_service as service

    monkeypatch.setattr(service, "MEDICAL_DOCUMENT_UPLOAD_ROOT", tmp_path / "medical_documents")
    owner, _ = auth(client, "vault-invalid@example.com")

    response = upload(
        client,
        owner,
        filename="not-really-a-pdf.pdf",
        data=b"<html>not a PDF</html>",
        content_type="application/pdf",
    )
    assert response.status_code == 415
    assert client.get("/api/medical-documents", headers=owner).json() == []


def test_soft_delete_hides_document_and_blocks_file_access(client, monkeypatch, tmp_path):
    from services import medical_document_service as service

    monkeypatch.setattr(service, "MEDICAL_DOCUMENT_UPLOAD_ROOT", tmp_path / "medical_documents")
    owner, _ = auth(client, "vault-delete@example.com")
    response = upload(client, owner)
    assert response.status_code == 201, response.text
    document_id = response.json()["document_id"]

    deleted = client.delete(f"/api/medical-documents/{document_id}", headers=owner)
    assert deleted.status_code == 204
    assert client.get("/api/medical-documents", headers=owner).json() == []
    assert client.get(f"/api/medical-documents/{document_id}/file", headers=owner).status_code == 404


def test_vault_audit_events_do_not_include_document_names_or_notes(client, monkeypatch, tmp_path):
    from services import medical_document_service as service

    monkeypatch.setattr(service, "MEDICAL_DOCUMENT_UPLOAD_ROOT", tmp_path / "medical_documents")
    owner, _ = auth(client, "vault-audit@example.com")
    response = upload(client, owner)
    assert response.status_code == 201, response.text

    events = stored_events()
    vault_events = [event for event in events if str(event.get("event_type", "")).startswith("vault.")]
    assert any(event["event_type"] == "vault.upload.accepted" for event in vault_events)
    serialised = json.dumps(vault_events, default=str)
    assert "cbc-private.png" not in serialised
    assert "Complete blood count" not in serialised
    assert "Annual check-up" not in serialised
