import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTypescript } from './helpers/load-typescript.mjs';

const api = loadTypescript('src/utils/schedule.ts');
const status = loadTypescript('src/utils/session-status.ts');

test('sessionMs reads Firestore timestamps preserved by the assistant session listener', () => {
  const timestamp = { toMillis: () => Date.parse('2030-01-15T00:00:00.000Z') };
  assert.equal(
    api.sessionMs({ date: '2030-01-14', dateTimestamp: timestamp }),
    Date.parse('2030-01-15T00:00:00.000Z'),
  );
});

test('sessionMs reads local date-only values and rejects invalid dates', () => {
  const expected = new Date(2030, 0, 15).getTime();
  assert.equal(api.sessionMs({ date: '2030-01-15' }), expected);
  assert.equal(api.sessionMs({ date: '2030-02-30' }), null);
  assert.equal(api.sessionMs({ date: 'not-a-date' }), null);
});

test('status sesi mengikuti timestamp server dan batas akhir eksklusif', () => {
  const start = Date.parse('2030-01-15T02:00:00.000Z');
  const end = start + 3_600_000;
  const session = {
    status: 'open', scheduledStartAt: { toMillis: () => start }, scheduledEndAt: end,
    dateLabel: 'Senin, 14 Januari 2030', startTime: '09:00', endTime: '10:00',
  };
  assert.equal(status.getSessionStatus(session, new Date(start - 1)), 'upcoming');
  assert.equal(status.getSessionStatus(session, new Date(start)), 'open');
  assert.equal(status.getSessionStatus(session, new Date(end)), 'closed');
  assert.equal(status.getSessionSchedule(session, false).start.toISOString(), '2030-01-14T02:00:00.000Z');
});

test('filter hari, minggu, dan bulan berada pada batas kalender WIB', () => {
  const date = Date.parse('2026-12-06T17:00:00Z');
  for (const period of ['day', 'week']) assert.equal(api.getWibPeriodRange(period, 0, date).start, date);
  const month = api.getWibPeriodRange('month', 0, date);
  assert.equal(new Date(month.start).toISOString(), '2026-11-30T17:00:00.000Z');
  assert.equal(new Date(month.end).toISOString(), '2026-12-31T17:00:00.000Z');
});
