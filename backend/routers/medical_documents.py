"""Authenticated, owner-only API for the patient's private medical document library."""
from datetime import date
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, Response
from starlette.concurrency import run_in_threadpool

from schemas.medical_document import MedicalDocumentResponse
from security import audit_events as audit
from security import faults
from security.config import get_settings
from security.identity import get_current_user
from security.rate_limit import rate_limit
from security.uploads import read_upload_limited
from services.medical_document_service import (
    create_medical_document,
    document_file_path,
    get_document_record,
    get_owned_document,
    list_patient_documents,
    soft_delete_document,
)

router = APIRouter(prefix="/api/medical-documents", tags=["Medical documents"])


@router.get("", response_model=list[MedicalDocumentResponse])
def list_documents(
    search: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=100, ge=1, le=100),
    user: dict = Depends(get_current_user),
):
    patient_id = str(user["_id"])
    rows = list_patient_documents(patient_id, search=search, limit=limit)
    audit.emit(
        "vault.read.allowed",
        outcome="success",
        resource_type="medical_document",
        target_relation="self",
        authorization_result="allowed",
        rule_id=audit.RULE_VAULT,
        details={"record_count": len(rows)},
    )
    return rows


@router.post(
    "",
    response_model=MedicalDocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    file: UploadFile = File(...),
    title: str | None = Form(default=None, max_length=120),
    document_type: str = Form(default="other"),
    document_date: date = Form(...),
    source: str | None = Form(default=None, max_length=120),
    notes: str | None = Form(default=None, max_length=1000),
    user: dict = Depends(get_current_user),
    _rl: None = Depends(rate_limit("vault_upload", "upload_per_hour", 3600)),
):
    allowed_types = {"lab_test", "prescription", "medical_report", "imaging", "other"}
    if document_type not in allowed_types:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose a valid document category.")

    try:
        file_bytes = await read_upload_limited(file, get_settings().max_prescription_bytes)
        created = await run_in_threadpool(
            create_medical_document,
            patient_id=str(user["_id"]),
            filename=file.filename or "",
            file_bytes=file_bytes,
            title=title,
            document_type=document_type,
            document_date=document_date,
            source=source,
            notes=notes,
        )
    except ValueError as exc:
        audit.emit(
            "vault.upload.rejected",
            outcome="rejected",
            resource_type="medical_document",
            details={"reason": "validation_failed"},
        )
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        audit.emit(
            "vault.upload.rejected",
            outcome="error",
            resource_type="medical_document",
            details={"reason": "storage_error"},
        )
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "The document could not be saved.") from exc
    finally:
        await file.close()

    audit.emit(
        "vault.upload.accepted",
        outcome="success",
        resource_type="medical_document",
        target_relation="self",
        authorization_result="allowed",
        rule_id=audit.RULE_VAULT,
        target_ref=audit.ref("medical_document", created["document_id"]),
    )
    return created


@router.get("/{document_id}/file")
def read_document_file(
    document_id: str,
    user: dict = Depends(get_current_user),
):
    patient_id = str(user["_id"])
    record = get_document_record(document_id)
    live = record is not None and "deleted_at" not in record
    owned = live and record.get("patient_id") == patient_id
    # fault (staging only): skip the owner check; the event below still records the true relationship
    if not owned and not (live and faults.fault_active("vault_read_idor")):
        audit.emit(
            "vault.read.denied",
            outcome="denied",
            resource_type="medical_document",
            authorization_result="denied",
            rule_id=audit.RULE_VAULT,
            target_relation="other_patient" if record is not None else "not_found",
            target_ref=audit.ref("medical_document", document_id),
        )
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medical document not found.")

    path = document_file_path(record)
    if path is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medical document file not found.")

    audit.emit(
        "vault.read.allowed",
        outcome="success",
        resource_type="medical_document",
        target_relation="self" if owned else "other_patient",
        authorization_result="allowed",
        rule_id=audit.RULE_VAULT,
        target_ref=audit.ref("medical_document", document_id),
    )
    filename = quote(record["original_filename"], safe="")
    return FileResponse(
        path,
        media_type=record["mime_type"],
        headers={
            "Content-Disposition": f"inline; filename*=UTF-8''{filename}",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: str,
    user: dict = Depends(get_current_user),
):
    patient_id = str(user["_id"])
    record = get_document_record(document_id)
    if record is None or record.get("patient_id") != patient_id or "deleted_at" in record:
        audit.emit(
            "vault.delete.denied",
            outcome="denied",
            resource_type="medical_document",
            authorization_result="denied",
            rule_id=audit.RULE_VAULT,
            target_relation="other_patient" if record is not None else "not_found",
            target_ref=audit.ref("medical_document", document_id),
        )
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medical document not found.")

    if not soft_delete_document(patient_id, document_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Medical document not found.")

    audit.emit(
        "vault.delete.completed",
        outcome="success",
        resource_type="medical_document",
        target_relation="self",
        authorization_result="allowed",
        rule_id=audit.RULE_VAULT,
        target_ref=audit.ref("medical_document", document_id),
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
