import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COOLDOWN_MS, GAP_MAX_MS, GAP_MIN_MS, createPacer, isRateLimit } from '../src/collection/fetchPace.js';
import { PRIORITY } from '../src/collection/fetchQueue.js';

const low = { priority: PRIORITY.low };
const normal = { priority: PRIORITY.normal };
const high = { priority: PRIORITY.high };

test('background reads keep a pause; a post the user waits for never does', () => {
  for (const r of [0, 1]) {
    const p = createPacer({ random: () => r });
    assert.equal(p.delay(low, 1000), 0, 'nothing read yet');
    p.noteRead(1000);
    const gap = r ? GAP_MAX_MS : GAP_MIN_MS;
    assert.equal(p.delay(low, 1000), gap);
    assert.equal(p.delay(normal, 1500), gap - 500);
    assert.equal(p.delay(high, 1000), 0);
    assert.equal(p.delay(low, 1000 + gap), 0);
  }
});

test('after 「too many requests」 only what the user asks for is tried', () => {
  const p = createPacer();
  assert.equal(p.blocked(low, 0), false);
  p.noteLimited(5000);
  assert.equal(p.blocked(low, 5000), true);
  assert.equal(p.blocked(normal, 5000 + COOLDOWN_MS - 1), true);
  assert.equal(p.blocked(high, 5000), false);
  assert.equal(p.blocked(low, 5000 + COOLDOWN_MS), false);
  assert.equal(isRateLimit(429), true);
  assert.equal(isRateLimit(404), false);
});
