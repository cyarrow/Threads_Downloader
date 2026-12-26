import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOG_MAX, addEntry, describe, formatLog } from '../src/errorLogModel.js';

test('keeps the newest entries and counts repeats', () => {
  let log = [];
  for (let i = 0; i < LOG_MAX + 5; i++) log = addEntry(log, { at: i, title: `t${i}`, detail: '' });
  assert.equal(log.length, LOG_MAX);
  assert.equal(log.at(-1).title, `t${LOG_MAX + 4}`);
  log = addEntry(log, { at: 999, title: `t${LOG_MAX + 4}`, detail: '' });
  assert.equal(log.length, LOG_MAX);
  assert.deepEqual([log.at(-1).times, log.at(-1).at], [2, 999]);
  assert.equal(addEntry('damaged', { at: 1, title: 'a', detail: '' }).length, 1);
});

test('describes errors and prints a readable file', () => {
  assert.match(describe(new TypeError('boom')), /^TypeError: boom\n/);
  assert.equal(describe(null), '');
  assert.ok(describe('x'.repeat(9999)).length <= 1500);
  const text = formatLog([{ at: 0, title: '讀取逾時', detail: 'u', times: 3 }], '1.1.0');
  assert.match(text, /1\.1\.0/);
  assert.match(text, /\[1970-01-01T00:00:00\.000Z\] 讀取逾時（3 次）\nu/);
  assert.match(formatLog([]), /沒有錯誤紀錄/);
});
