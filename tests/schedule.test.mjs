import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTypescript } from './helpers/load-typescript.mjs';

const api = loadTypescript('src/utils/schedule.ts');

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
