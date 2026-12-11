"""Public response contract for the patient's private medical document library."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


MedicalDocumentType = Literal[
    "lab_test",
    "prescription",
    "medical_report",
    "imaging",
    "other",
]


class MedicalDocumentFileMetadata(BaseModel):
    original_filename: str
    mime_type: Literal["application/pdf", "image/jpeg", "image/png"]
    size_bytes: int = Field(ge=1)


class MedicalDocumentResponse(BaseModel):
    document_id: str
    title: str
    document_type: MedicalDocumentType
    document_date: str
    uploaded_at: datetime
    original_filename: str
    mime_type: Literal["application/pdf", "image/jpeg", "image/png"]
    size_bytes: int = Field(ge=1)
    source: str | None = None
    notes: str | None = None
