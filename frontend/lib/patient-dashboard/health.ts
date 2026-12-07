import type { Assessment } from './api';

export type CompanionState = 'neutral' | 'encouraging' | 'gentle';
const supported = new Set(['diabetes', 'heart', 'kidney', 'anemia']);
export type RecordedRisk = "very low" | "low" | "moderate" | "high" | "very high";

export function riskLabel(
  record: Assessment
): RecordedRisk | null {
  if (
    record.type === "diabetes" ||
    !supported.has(record.type) ||
    record.prediction?.success === false
  ) {
    return null;
  }

  const value = record.prediction?.risk_level;

  if (typeof value !== "string") {
    return null;
  }

  const label = value
    .trim()
    .toLowerCase()
    .replace(/ risk$/, "");

  switch (label) {
    case "very high":
    case "very low":
    case "low":
    case "moderate":
    case "high":
      return label;

    default:
      return null;
  }
}

// Presentation policy, not a clinical scoring algorithm. Never use confidence,
// condition text, number of records, or missing data to infer health.
export function companionContext(records: Assessment[], now = Date.now()) {
  const screenings = SUPPORTED_CATEGORIES.map(category => createScreeningSummary(records, category, now));
  const context = getMediContext(screenings);
  const current = screenings.filter(item => isLow(item) || needsReview(item) || item.status === "below-threshold");
  const state: CompanionState = context.pose === "caring" ? "gentle"
    : screenings.some(isLow) && screenings.every(allowsRoutineMessage) ? "encouraging" : "neutral";
  return {
    state, coverage: current.length, title: context.title, explanation: context.explanation,
    records: current.flatMap(item => item.record ? [item.record] : []),
  };
}

type SupportedCategory = "heart" | "diabetes" | "kidney" | "anemia";

type ScreeningStatus =
  | RecordedRisk
  | "below-threshold"
  | "clinical-review"
  | "inconclusive"
  | "not-assessed"
  | "outdated"
  | "unavailable";

interface ScreeningSummary {
  category: SupportedCategory;
  status: ScreeningStatus;
  record?: Assessment;
  timestamp?: number;
}

export const SUPPORTED_CATEGORIES: SupportedCategory[] = [
  "heart",
  "diabetes",
  "kidney",
  "anemia",
];

export const RECENCY_DAYS = 30;
const RECENCY_WINDOW = RECENCY_DAYS * 24 * 60 * 60 * 1000;


function normalizeCategory(type: string): SupportedCategory | null {
  const normalized = type.trim().toLowerCase().replaceAll("-", "_");

  if (normalized.includes("heart")) return "heart";
  if (normalized.includes("diabetes")) return "diabetes";
  if (normalized.includes("kidney") || normalized.includes("ckd")) {
    return "kidney";
  }
  if (normalized.includes("anemia") || normalized.includes("anaemia")) {
    return "anemia";
  }

  return null;
}

export function safeTimestamp(date: string | undefined): number | undefined {
  if (!date) return undefined;

  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

export function formatDate(date: string | undefined): string {
  const timestamp = safeTimestamp(date);

  if (!timestamp) return "Date not recorded";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(timestamp));
}

export function formatCategory(category: string): string {
  return category
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function statusLabel(status: ScreeningStatus): string {
  const labels: Record<ScreeningStatus, string> = {
    "very high": "Very high risk",
    "very low": "Very low risk",
    low: "Low risk",
    moderate: "Moderate risk",
    high: "High risk",
    "not-assessed": "Not assessed",
    outdated: "Outdated result",
    unavailable: "Result unavailable",
    "below-threshold": "Below screening threshold",
    "clinical-review": "Clinical review needed",
    "inconclusive": "Inconclusive result",
  };

  return labels[status];
}

export function createScreeningSummary(
  records: Assessment[],
  category: SupportedCategory,
  now: number,
): ScreeningSummary {
  const matchingRecords = records
    .filter((record) => normalizeCategory(record.type) === category)
    .map((record) => ({
      record,
      timestamp: safeTimestamp(record.date),
    }))
    .sort((left, right) => (right.timestamp ?? 0) - (left.timestamp ?? 0));

  const latest = matchingRecords[0];

  if (!latest) {
    return {
      category,
      status: "not-assessed",
    };
  }

  if (!latest.timestamp) {
    return {
      category,
      status: "unavailable",
      record: latest.record,
    };
  }

  const age = now - latest.timestamp;

  if (age < 0 || age > RECENCY_WINDOW) {
    return {
      category,
      status: "outdated",
      record: latest.record,
      timestamp: latest.timestamp,
    };
  }
  if (category === "diabetes") {
    const prediction = latest.record.prediction;

    let status: ScreeningStatus = "unavailable";

    if (
      prediction?.schema_version === "diabetes-v2" &&
      prediction.confirmed === true &&
      prediction.success !== false
    ) {
      const result = String(
        prediction.status ?? ""
      ).toLowerCase();

      if (result.startsWith("below")) {
        status = "below-threshold";
      } else if (
        result.includes("clinical review") ||
        result.startsWith("within") ||
        result.startsWith("at or above") ||
        result.startsWith("abnormal") ||
        result.startsWith("low glucose") ||
        result.startsWith("different findings")
      ) {
        status = "clinical-review";
      } else if (
        result.includes("insufficient")
      ) {
        status = "inconclusive";
      }
    }

    return {
      category,
      status,
      record: latest.record,
      timestamp: latest.timestamp,
    };
  }

  const risk = riskLabel(latest.record);

  if (!risk) {
    return {
      category,
      status: "unavailable",
      record: latest.record,
      timestamp: latest.timestamp,
    };
  }

  return {
    category,
    status: risk,
    record: latest.record,
    timestamp: latest.timestamp,
  };
}

export function getRecommendation(record: Assessment | undefined): string | null {
  if (!record?.recommendations?.length) return null;
  return record.recommendations[0];
}

export function needsReview(screening: ScreeningSummary) {
  return ["very high", "high", "moderate", "clinical-review"].includes(screening.status);
}

export function isLow(screening: ScreeningSummary) {
  return screening.status === "low" || screening.status === "very low";
}

function allowsRoutineMessage(item: ScreeningSummary) {
  return isLow(item) || item.status === "below-threshold" || item.status === "not-assessed";
}

export function getMediContext(screenings: ScreeningSummary[]) {
  const priority = ["very high", "high", "clinical-review", "moderate"]
    .map(status => screenings.find(screening => screening.status === status))
    .find(Boolean);
  if (priority) {
    return {
      pose: "caring",
      image: "/images/medi/caring.png",
      title: "A result deserves attention",
      message: `Your recent ${formatCategory(priority.category)} screening was recorded as “${statusLabel(priority.status)}”. Open the saved result to review the details.`,
      action: "Review assessment history",
      href: "/dashboard/assessments",
      explanation:
        "An explicitly recorded elevated-risk result takes priority over routine dashboard states. Low-risk findings never cancel it.",
    };
  }

  if (screenings.some(isLow) && screenings.every(allowsRoutineMessage)) {
    return {
      pose: "idle",
      image: "/images/medi/idle.png",
      title: "Keep following your care plan",
      message:
        "Your available recent supported screenings have low-risk labels. Continue following the recommendations saved with your results.",
      action: "Review recent results",
      href: "/dashboard/assessments",
      explanation:
        "This message uses only explicit recent risk labels. It does not describe your overall health or provide a diagnosis.",
    };
  }

  return {
    pose: "idle",
    image: "/images/medi/idle.png",
    title: "Your health history is here",
    message:
      "Review your saved assessments and medical records whenever you need them. Missing information is never interpreted as a low-risk result.",
    action: "Open medical records",
    href: "/dashboard/medical-history",
    explanation:
      "There is not enough valid recent supported screening information to select a health-related response.",
  };
}
