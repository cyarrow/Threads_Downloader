import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markSaved, pipeline, remaining, resumable, startPlan } from '../src/downloadPlan.js';

const post = (n, code = 'A') => ({ code, media: Array.from({ length: n }, () => ({})) });

test('a retry goes on with the files that are missing', () => {
  let plan = startPlan('A', 5, [0, 2, 4]);
  plan = markSaved(markSaved(plan, 0), 0);
  assert.deepEqual(remaining(plan), [2, 4]);
  assert.equal(resumable(plan, post(5)), plan);
  assert.equal(resumable(plan, post(5, 'B')), null, 'another post');
  assert.equal(resumable(plan, post(4)), null, 'the post changed');
  assert.equal(resumable(markSaved(markSaved(plan, 2), 4), post(5)), null, 'nothing left');
  assert.equal(resumable(null, post(5)), null);
});

const later = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));

test('pipeline prepares side by side and commits in order', async () => {
  let running = 0;
  let peak = 0;
  const order = [];
  await pipeline(6, 3, {
    prepare: async (i) => {
      peak = Math.max(peak, ++running);
      await later((6 - i) * 4);
      running--;
      return `f${i}`;
    },
    commit: async (i, f) => {
      order.push([i, f]);
    },
  });
  assert.deepEqual(order.map(([i]) => i), [0, 1, 2, 3, 4, 5]);
  assert.equal(order[3][1], 'f3');
  assert.ok(peak > 1 && peak <= 3, `peak ${peak}`);
});

test('pipeline stops at the first failure and cleans up what was prepared', async () => {
  const done = [];
  const dropped = [];
  const started = [];
  await assert.rejects(
    pipeline(8, 3, {
      prepare: async (i) => {
        started.push(i);
        await later(2);
        if (i === 2) throw new Error('offline');
        return i;
      },
      commit: async (i) => done.push(i),
      discard: (i) => dropped.push(i),
    }),
    /offline/,
  );
  assert.deepEqual(done, [0, 1]);
  assert.deepEqual(dropped, started.filter((i) => i > 2));
  assert.ok(!started.includes(7), 'later files are never fetched');
});

test('pipeline with nothing to do', async () => {
  await pipeline(0, 3, { prepare: assert.fail, commit: assert.fail });
});
