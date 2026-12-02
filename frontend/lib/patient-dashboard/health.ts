import type { Assessment } from './api';

export type CompanionState = 'neutral' | 'encouraging' | 'gentle';
const supported = new Set(['diabetes', 'heart', 'kidney', 'anemia']);
export function riskLabel(record: Assessment): string | null {
  if (!supported.has(record.type) || record.prediction?.success === false) return null;
  const value = record.prediction?.risk_level;
  if (typeof value !== 'string') return null;
  const label = value.trim().toLowerCase().replace(/ risk$/, '');
  return ['low', 'moderate', 'high'].includes(label) ? label : null;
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
  if (labels.some(label => label === 'high' || label === 'moderate')) {
    return { state: 'gentle' as CompanionState, title: 'A little extra care', explanation: 'A recent screening has an elevated risk label. Sage is taking a calmer pace. Open the result to review its recorded recommendations.', records: recent };
  }
  if (labels.length && labels.every(label => label === 'low')) {
    return { state: 'encouraging' as CompanionState, title: 'A little encouragement', explanation: 'Your available recent screenings have low risk labels. Sage is celebrating those results—not declaring your overall health.', records: recent };
  }
  return { state: 'neutral' as CompanionState, title: 'Here to keep you company', explanation: 'There is not enough recent, supported screening information to choose a health-related response. Sage stays neutral.', records: recent };
}
