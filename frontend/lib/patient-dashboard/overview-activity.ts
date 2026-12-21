import type { Assessment } from "./api";
import type { MedicalDocument } from "./documents-api";
import type { PrescriptionResponse } from "../api/prescriptions";
import type { CheckoutHistoryItem } from "../pharmacy/orders";

export type OverviewActivityKind = "assessment" | "document" | "prescription" | "order";

export interface OverviewActivityItem {
  id: string;
  kind: OverviewActivityKind;
  title: string;
  description: string;
  date: string;
  href: string;
}

interface OverviewActivityInput {
  records: Assessment[];
  documents: MedicalDocument[];
  prescriptions: PrescriptionResponse[];
  orders: CheckoutHistoryItem[];
}

interface TimestampedActivity extends OverviewActivityItem {
  timestamp: number;
}

function timestampOf(value: string | undefined): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function humanize(value: string): string {
  return value
    .trim()
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function assessmentCategory(type: string): string {
  const normalized = type.trim().toLowerCase().replaceAll("-", "_");
  const labels: Record<string, string> = {
    heart: "Heart assessment",
    diabetes: "Diabetes screening",
    kidney: "Kidney screening",
    anemia: "Anemia screening",
    anaemia: "Anemia screening",
    skin: "Skin analysis",
    skin_disease: "Skin analysis",
    bone: "Bone screening",
    fracture: "Bone screening",
    x_ray: "Bone screening",
    xray: "Bone screening",
  };
  return labels[normalized] ?? `${humanize(type)} assessment`;
}

export function buildOverviewActivity(
  input: OverviewActivityInput,
  limit = 6,
  locale = "en-EG",
): OverviewActivityItem[] {
  const items: TimestampedActivity[] = [];

  for (const record of input.records) {
    const timestamp = timestampOf(record.date);
    if (timestamp === null) continue;
    const experimentalNami = record.prediction?.assessment_type === "experimental-ai"
      || record.prediction?.method === "transfer_nami";

    items.push({
      id: `assessment:${record.id}`,
      kind: "assessment",
      title: record.condition?.trim() || "Saved assessment",
      description: experimentalNami
        ? "Experimental Transfer-NAMI screening · Result saved"
        : `${assessmentCategory(record.type)} · Result saved`,
      date: record.date,
      href: `/dashboard/assessments#${encodeURIComponent(record.id)}`,
      timestamp,
    });
  }

  for (const document of input.documents) {
    const timestamp = timestampOf(document.uploaded_at);
    if (timestamp === null) continue;

    items.push({
      id: `document:${document.document_id}`,
      kind: "document",
      title: document.title?.trim() || document.original_filename,
      description: `Added to medical library · ${humanize(document.document_type)}`,
      date: document.uploaded_at,
      href: "/dashboard/medical-history",
      timestamp,
    });
  }

  for (const prescription of input.prescriptions) {
    const timestamp = timestampOf(prescription.created_at);
    if (timestamp === null) continue;

    items.push({
      id: `prescription:${prescription.prescription_id}`,
      kind: "prescription",
      title: prescription.file.original_name || "Prescription upload",
      description: `Prescription · ${humanize(prescription.status)}`,
      date: prescription.created_at,
      href: `/patient/prescriptions/${encodeURIComponent(prescription.prescription_id)}`,
      timestamp,
    });
  }

  for (const checkout of input.orders) {
    const timestamp = timestampOf(checkout.created_at);
    if (timestamp === null) continue;

    const amount = new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "EGP",
    }).format(checkout.original_total_piastres / 100);
    items.push({
      id: `order:${checkout.checkout_reference}`,
      kind: "order",
      title: "Pharmacy order placed",
      description: `${checkout.checkout_reference} · ${amount}`,
      date: checkout.created_at,
      href: `/pharmacy/orders/${encodeURIComponent(checkout.checkout_reference)}`,
      timestamp,
    });
  }

  return items
    .sort((left, right) => right.timestamp - left.timestamp)
    .slice(0, Math.max(0, limit))
    .map(({ timestamp: _timestamp, ...item }) => item);
}
