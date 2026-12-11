import assert from 'node:assert/strict';
import test from 'node:test';
import { createScreeningSummary, getMediContext, needsReview } from '../lib/patient-dashboard/health.ts';

const now = Date.parse('2026-01-10T12:00:00Z');
function summary(type, prediction, age = 0) {
  const date = new Date(now - age * 86400000).toISOString();
  return createScreeningSummary([{ type, prediction, date }], type, now);
}

test('keeps both heart risk extremes and prioritizes very high', () => {
  const high = summary('heart', {risk_level: 'Very High'});
  assert.equal(high.status, 'very high');
  assert.equal(needsReview(high), true);
  assert.equal(getMediContext([high]).pose, 'caring');
  assert.equal(summary('heart', {risk_level: 'Very Low'}).status, 'very low');
});

test('diabetes review overrides a low heart result in both message and pose', () => {
  const diabetes = summary('diabetes', {schema_version: 'diabetes-v2', confirmed: true, status: 'Within diabetes screening range'});
  assert.equal(needsReview(diabetes), true);
  const context = getMediContext([summary('heart', {risk_level: 'Low'}), diabetes]);
  assert.equal(context.pose, 'caring');
  assert.match(context.message, /Clinical review needed/);
});

test('stale, failed and legacy records do not produce a current risk label', () => {
  assert.equal(summary('heart', {risk_level: 'Very High'}, 31).status, 'outdated');
  assert.equal(summary('heart', {risk_level: 'Low', success: false}).status, 'unavailable');
  assert.equal(summary('diabetes', {risk_level: 'Low'}).status, 'unavailable');
});

test('covers all six patient screening categories without inventing risk labels', async () => {
  const { SUPPORTED_CATEGORIES, getScreeningCoverage } = await import('../lib/patient-dashboard/health.ts');
  assert.deepEqual(SUPPORTED_CATEGORIES, ['kidney', 'diabetes', 'skin', 'heart', 'anemia', 'bone']);

  const records = [
    { id: 'skin-1', type: 'skin_disease', date: new Date(now).toISOString(), condition: 'Skin result', inputs: null, prediction: { success: true, diagnosis: 'recorded result' }, recommendations: [] },
    { id: 'bone-1', type: 'fracture', date: new Date(now).toISOString(), condition: 'X-ray result', inputs: null, prediction: { success: true, diagnosis: 'No fracture' }, recommendations: [] },
  ];
  const skin = createScreeningSummary(records, 'skin', now);
  const bone = createScreeningSummary(records, 'bone', now);
  assert.equal(skin.status, 'result-available');
  assert.equal(bone.status, 'result-available');
  assert.equal(getScreeningCoverage([skin, bone]), 2);
});

test('does not count unavailable or outdated results as current coverage', async () => {
  const { getScreeningCoverage } = await import('../lib/patient-dashboard/health.ts');
  const outdated = summary('heart', { risk_level: 'Low' }, 31);
  const unavailable = summary('kidney', { success: false, risk_level: 'Low' });
  assert.equal(getScreeningCoverage([outdated, unavailable]), 0);
});

test('builds one chronological activity feed from all patient record sources', async () => {
  const { buildOverviewActivity } = await import('../lib/patient-dashboard/overview-activity.ts');
  const base = Date.parse('2026-12-01T09:00:00.000Z');
  const at = (days) => new Date(base + days * 86400000).toISOString();
  const timeline = buildOverviewActivity({
    records: [{ id: 'assessment-1', type: 'heart', date: at(1), condition: 'Heart assessment', inputs: null, prediction: null, recommendations: [] }],
    documents: [{ document_id: 'document-1', title: 'HbA1c report', document_type: 'lab_test', document_date: at(1), uploaded_at: at(2), original_filename: 'hba1c.pdf', mime_type: 'application/pdf', size_bytes: 100 }],
    prescriptions: [{ prescription_id: 'rx-1', patient_id: 'patient-1', branch_id: 'branch-1', status: 'pending_review', ocr_status: 'draft_ready', file: { original_name: 'prescription.pdf', content_type: 'application/pdf', size_bytes: 100 }, ocr_items: [], reviewed_items: [], reviewed_by: null, review_notes: null, reviewed_at: null, created_at: at(3), updated_at: at(3) }],
    orders: [{ checkout_reference: 'checkout-1', created_at: at(4), currency: 'EGP', original_total_piastres: 12500 }],
  });

  assert.deepEqual(timeline.map((item) => item.kind), ['order', 'prescription', 'document', 'assessment']);
  assert.equal(timeline[0].href, '/pharmacy/orders/checkout-1');
  assert.equal(timeline[1].href, '/patient/prescriptions/rx-1');
  assert.equal(timeline[2].href, '/dashboard/medical-history');
  assert.equal(timeline[3].href, '/dashboard/assessments#assessment-1');
});

test('skips undated activity and caps the overview timeline', async () => {
  const { buildOverviewActivity } = await import('../lib/patient-dashboard/overview-activity.ts');
  const records = Array.from({ length: 8 }, (_, index) => ({
    id: `assessment-${index}`,
    type: 'heart',
    date: new Date(Date.parse('2026-12-01T00:00:00.000Z') + index * 86400000).toISOString(),
    condition: `Assessment ${index}`,
    inputs: null,
    prediction: null,
    recommendations: [],
  }));
  records.push({ id: 'undated', type: 'heart', date: '', condition: 'Undated', inputs: null, prediction: null, recommendations: [] });

  const timeline = buildOverviewActivity({ records, documents: [], prescriptions: [], orders: [] }, 5);
  assert.equal(timeline.length, 5);
  assert.equal(timeline[0].title, 'Assessment 7');
  assert.equal(timeline.some((item) => item.title === 'Undated'), false);
});
