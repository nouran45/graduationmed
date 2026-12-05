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
