export function formatPatientDate(
  value: string | undefined,
  locale: string,
  unavailable: string,
): string {
  const timestamp = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(timestamp) || !timestamp) return unavailable;

  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(timestamp));
}

export function formatPatientFileSize(
  bytes: number,
  locale: string,
  unavailable: string,
): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return unavailable;

  if (bytes < 1024 * 1024) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(bytes / 1024)} KB`;
  }

  return `${new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(bytes / (1024 * 1024))} MB`;
}

export function formatPatientStatus(
  status: string,
  language: "en" | "ar",
  translate: (text: string) => string,
): string {
  const normalized = status.trim().toLowerCase();
  const english = normalized.replaceAll("_", " ");
  const knownLabels: Record<string, string> = {
    uploaded: "Uploaded",
    ocr_processing: "OCR Processing",
    pending_review: "Pending Review",
    reviewed: "Reviewed",
    rejected: "Rejected",
    cancelled: "Cancelled",
    not_started: "Not Started",
    processing: "Processing",
    draft_ready: "Draft Ready",
    failed: "Failed",
  };
  const label = knownLabels[normalized];

  return language === "ar" && label ? translate(label) : english;
}
