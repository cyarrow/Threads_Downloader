import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_GAP_MS, MISSED_ONCE, missFields, unmissFields } from '../src/collection/goneModel.js';

test('a post counts as deleted on the second miss, some time after the first', () => {
  const ready = { status: 'ready', error: null };
  assert.deepEqual(missFields(ready, { now: 0 }), { error: MISSED_ONCE });
  const missed = { status: 'ready', error: MISSED_ONCE };
  assert.equal(missFields(missed, { now: 1000, firstMissAt: 0 }), null, 'too soon');
  assert.deepEqual(missFields(missed, { now: MIN_GAP_MS, firstMissAt: 0 }), { status: 'sourceDeleted' });
  assert.deepEqual(missFields(missed, { now: 5 }), { status: 'sourceDeleted' }, 'first miss was in an earlier session');
  assert.equal(missFields({ status: 'sourceDeleted' }, { now: 5 }), null);
});

test('misses that were the reader’s fault are taken back', () => {
  assert.deepEqual(unmissFields({ status: 'sourceDeleted', error: MISSED_ONCE }), { status: 'ready', error: null });
  assert.deepEqual(unmissFields({ status: 'ready', error: MISSED_ONCE }), { error: null });
  assert.equal(unmissFields({ status: 'ready', error: null }), null);
});
