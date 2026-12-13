import { ApiError, apiJson, authFetch } from "@/lib/auth-client";

export type MedicalDocumentType = "lab_test" | "prescription" | "medical_report" | "imaging" | "other";

export interface MedicalDocument {
  document_id: string;
  title: string;
  document_type: MedicalDocumentType;
  document_date: string;
  uploaded_at: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  source?: string | null;
  notes?: string | null;
}

export interface UploadMedicalDocumentInput {
  file: File;
  title: string;
  documentType: MedicalDocumentType;
  documentDate: string;
  source?: string;
  notes?: string;
}

const DOCUMENTS_PATH = "/api/medical-documents";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const ALLOWED_EXTENSIONS = new Set(["pdf", "jpg", "jpeg", "png"]);

export async function listMedicalDocuments(signal?: AbortSignal): Promise<MedicalDocument[]> {
  const response = await apiJson<MedicalDocument[] | { items?: MedicalDocument[] }>(DOCUMENTS_PATH, {
    signal,
    cache: "no-store",
  });
  if (Array.isArray(response)) return response;
  return Array.isArray(response.items) ? response.items : [];
}

export async function uploadMedicalDocument(input: UploadMedicalDocumentInput): Promise<MedicalDocument> {
  if (input.file.size < 1) throw new Error("The selected file is empty.");
  if (input.file.size > MAX_FILE_BYTES) throw new Error("The selected file is larger than 10 MB.");
  const extension = input.file.name.split(".").pop()?.toLowerCase() ?? "";
  if (input.file.type ? !ALLOWED_TYPES.has(input.file.type) : !ALLOWED_EXTENSIONS.has(extension)) {
    throw new Error("Choose a PDF, JPG or PNG file.");
  }
  if (!input.documentDate) throw new Error("Add the date shown on the document.");

  const body = new FormData();
  body.append("file", input.file);
  body.append("title", input.title.trim() || input.file.name);
  body.append("document_type", input.documentType);
  body.append("document_date", input.documentDate);
  if (input.source?.trim()) body.append("source", input.source.trim());
  if (input.notes?.trim()) body.append("notes", input.notes.trim());

  return apiJson<MedicalDocument>(DOCUMENTS_PATH, { method: "POST", body });
}

export async function openMedicalDocument(documentId: string): Promise<{ url: string; filename: string; mimeType: string }> {
  const response = await authFetch(`${DOCUMENTS_PATH}/${encodeURIComponent(documentId)}/file`, {
    cache: "no-store",
  });
  if (!response.ok) {
    if (response.status === 404) throw new ApiError("This file could not be found in your medical library.", 404);
    throw new ApiError("The document could not be opened. Please try again.", response.status);
  }

  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const quoted = disposition.match(/filename="?([^";]+)"?/i)?.[1];
  const filename = encoded ? decodeURIComponent(encoded) : quoted ?? "medical-document";
  return {
    url: URL.createObjectURL(blob),
    filename,
    mimeType: response.headers.get("Content-Type") ?? blob.type,
  };
}


export async function deleteMedicalDocument(documentId: string): Promise<void> {
  const response = await authFetch(`${DOCUMENTS_PATH}/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
    cache: "no-store",
  });
  if (!response.ok) {
    if (response.status === 404) {
      throw new ApiError("This document is no longer available in your medical library.", 404);
    }
    throw new ApiError("The document could not be removed. Please try again.", response.status);
  }
}
