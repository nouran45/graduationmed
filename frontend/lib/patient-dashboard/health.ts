import type { Assessment } from './api';

export type CompanionState = 'neutral' | 'encouraging' | 'gentle';
const supported = new Set(['diabetes', 'heart', 'kidney', 'anemia']);
export type RecordedRisk = "low" | "moderate" | "high";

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
  const latest = new Map<string, Assessment>();
  for (const record of records) {
    if (!supported.has(record.type)) continue;
    const date = Date.parse(record.date);
    if (!Number.isFinite(date) || date > now || now - date > 30 * 86400000) continue;
    const previous = latest.get(record.type);
    if (!previous || date > Date.parse(previous.date)) latest.set(record.type, record);
  }
  const recent = [...latest.values()];
  const labels = recent.map(riskLabel);
  const coverage = recent.filter(record => riskLabel(record) || (
    record.type === 'diabetes' && record.prediction?.schema_version === 'diabetes-v2' &&
    record.prediction.confirmed === true && (typeof record.prediction.score === 'number' ||
    (Array.isArray(record.prediction.measurements) && record.prediction.measurements.length > 0))
  )).length;
  if (labels.some(label => label === 'high' || label === 'moderate')) {
    return { coverage, state: 'gentle' as CompanionState, title: 'A little extra care', explanation: 'A recent screening has an elevated risk label. Medi is taking a calmer pace. Open the result to review its recorded recommendations.', records: recent };
  }
  if (labels.length && labels.every(label => label === 'low')) {
    return { coverage, state: 'encouraging' as CompanionState, title: 'A little encouragement', explanation: 'Your available recent screenings have low risk labels. Medi is celebrating those results—not declaring your overall health.', records: recent };
  }
  return { coverage, state: 'neutral' as CompanionState, title: 'Here to keep you company', explanation: 'There is not enough recent, supported screening information to choose a health-related response. Medi stays neutral.', records: recent };
}
