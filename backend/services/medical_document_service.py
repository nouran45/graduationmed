"""Private storage and patient-scoped persistence for general medical documents."""
from __future__ import annotations

import os
import re
from datetime import date, datetime, timezone
from pathlib import Path
from uuid import uuid4

from database import medical_documents_collection
from security.uploads import CONTENT_TYPE, EXTENSION, safe_display_filename, sniff_type, validate_image_bytes


MEDICAL_DOCUMENT_UPLOAD_ROOT = Path(
    os.getenv("MEDICAL_DOCUMENT_UPLOAD_ROOT")
    or (Path(__file__).resolve().parents[1] / "private_uploads" / "medical_documents")
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def _serialize_document(document: dict | None) -> dict | None:
    if document is None:
        return None
    row = document.copy()
    row.pop("_id", None)
    # Storage and ownership fields must never cross the API boundary.
    for key in ("patient_id", "storage_name", "deleted_at"):
        row.pop(key, None)
    return row


def create_medical_document(
    *,
    patient_id: str,
    filename: str,
    file_bytes: bytes,
    title: str | None,
    document_type: str,
    document_date: date,
    source: str | None = None,
    notes: str | None = None,
) -> dict:
    kind = sniff_type(file_bytes)
    if kind not in ("pdf", "jpeg", "png"):
        raise ValueError("Only PDF, JPG and PNG files are supported.")
    if kind in ("jpeg", "png"):
        validate_image_bytes(file_bytes)

    MEDICAL_DOCUMENT_UPLOAD_ROOT.mkdir(parents=True, exist_ok=True)
    document_id = f"document_{uuid4().hex}"
    storage_name = f"{uuid4().hex}{EXTENSION[kind]}"
    storage_path = MEDICAL_DOCUMENT_UPLOAD_ROOT / storage_name
    storage_path.write_bytes(file_bytes)

    safe_name = safe_display_filename(filename, default="medical-document")
    clean_title = (title or "").strip()[:120] or safe_name
    now = _utc_now()
    document = {
        "document_id": document_id,
        "patient_id": patient_id,
        "title": clean_title,
        "document_type": document_type,
        "document_date": document_date.isoformat(),
        "uploaded_at": now,
        "original_filename": safe_name,
        "mime_type": CONTENT_TYPE[kind],
        "size_bytes": len(file_bytes),
        "source": (source or "").strip()[:120] or None,
        "notes": (notes or "").strip()[:1000] or None,
        "storage_name": storage_name,
    }
    try:
        medical_documents_collection.insert_one(document)
    except Exception:
        storage_path.unlink(missing_ok=True)
        raise
    return _serialize_document(document)


def list_patient_documents(patient_id: str, search: str | None = None, limit: int = 100) -> list[dict]:
    query: dict = {"patient_id": patient_id, "deleted_at": {"$exists": False}}
    if search and search.strip():
        pattern = re.escape(search.strip()[:100])
        query["$or"] = [
            {"title": {"$regex": pattern, "$options": "i"}},
            {"original_filename": {"$regex": pattern, "$options": "i"}},
            {"document_type": {"$regex": pattern, "$options": "i"}},
            {"source": {"$regex": pattern, "$options": "i"}},
        ]
    rows = medical_documents_collection.find(query).sort(
        [("document_date", -1), ("uploaded_at", -1)]
    ).limit(limit)
    return [_serialize_document(row) for row in rows]


def get_document_record(document_id: str) -> dict | None:
    return medical_documents_collection.find_one({"document_id": document_id})


def get_owned_document(patient_id: str, document_id: str) -> dict | None:
    return medical_documents_collection.find_one({
        "document_id": document_id,
        "patient_id": patient_id,
        "deleted_at": {"$exists": False},
    })


def document_file_path(document: dict) -> Path | None:
    storage_name = document.get("storage_name")
    if not isinstance(storage_name, str) or not storage_name or Path(storage_name).name != storage_name:
        return None
    root = MEDICAL_DOCUMENT_UPLOAD_ROOT.resolve()
    path = (root / storage_name).resolve()
    if path.parent != root or not path.is_file():
        return None
    return path


def soft_delete_document(patient_id: str, document_id: str) -> bool:
    result = medical_documents_collection.update_one(
        {
            "document_id": document_id,
            "patient_id": patient_id,
            "deleted_at": {"$exists": False},
        },
        {"$set": {"deleted_at": _utc_now()}},
    )
    return result.modified_count == 1
