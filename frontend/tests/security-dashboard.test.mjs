import assert from 'node:assert/strict';
import test from 'node:test';
import { eventQuery, fillBuckets, nextActions, resultTone, scoreBand, shortRef } from '../lib/security/dashboard.ts';

test('alert actions follow open -> acknowledged -> resolved, with reopen', () => {
  assert.deepEqual(nextActions('open').map((a) => a.to), ['acknowledged', 'resolved']);
  assert.deepEqual(nextActions('acknowledged').map((a) => a.to), ['resolved', 'open']);
  assert.deepEqual(nextActions('resolved').map((a) => a.to), ['open']);
});

test('timeline gaps are filled so the x axis is continuous (hours and days, UTC keys like the API)', () => {
  const now = Date.parse('2026-12-17T09:40:00Z');
  const empty = { requests: 0 };
  const rows = fillBuckets([{ bucket: '2026-12-17T08:00:00Z', requests: 7 }], 3, 'hour', empty, now);
  assert.deepEqual(rows.map((r) => r.bucket), ['2026-12-17T07:00:00Z', '2026-12-17T08:00:00Z', '2026-12-17T09:00:00Z']);
  assert.deepEqual(rows.map((r) => r.requests), [0, 7, 0]);
  const days = fillBuckets([], 168, 'day', empty, now);
  assert.equal(days.length, 7);
  assert.equal(days.at(-1).bucket, '2026-12-17T00:00:00Z');
});

test('event filters drop empty values and add paging', () => {
  const q = eventQuery({ rule_id: 'RX-01', outcome: '', ip_hash: '  ' }, 100, '2026-12-17T09:00:00.000Z');
  assert.equal(q.toString(), 'rule_id=RX-01&limit=100&until=2026-12-17T09%3A00%3A00.000Z');
});

test('small display helpers', () => {
  assert.equal(shortRef('session_0123456789abcdef', 10), 'session_01…');
  assert.equal(shortRef(null), '—');
  assert.equal(scoreBand(0.3, 0.28), 'high');
  assert.equal(scoreBand(0.2, 0.28), 'elevated');
  assert.equal(scoreBand(0.01, 0.28), 'low');
  assert.equal(resultTone('violation'), 'red');
  assert.equal(resultTone('blocked'), 'amber');
  assert.equal(resultTone('whatever'), 'slate');
});
