// How fast the reader opens Threads pages. A post the user is waiting for is read
// at once. Everything else (全部重試, posts of an imported backup, refreshes at
// launch) keeps a pause between pages, so a long queue doesn't look like a script,
// and stops for a while when Threads answers 「too many requests」.
// Pure: Node-testable.
import { PRIORITY } from './fetchQueue.js';

export const GAP_MIN_MS = 2000;
export const GAP_MAX_MS = 5000;
export const COOLDOWN_MS = 15 * 60 * 1000;

const isUrgent = (item) => (item.priority ?? PRIORITY.low) >= PRIORITY.high;

export function createPacer({ random = Math.random } = {}) {
  let nextAt = 0; // earliest start of the next background read
  let limitedUntil = 0;
  return {
    // A page was opened (or a read ended): the next background one waits a bit.
    noteRead(now = Date.now()) {
      nextAt = now + GAP_MIN_MS + random() * (GAP_MAX_MS - GAP_MIN_MS);
    },
    noteLimited(now = Date.now()) {
      limitedUntil = now + COOLDOWN_MS;
    },
    // ms to wait before reading `item`; 0 = now.
    delay(item, now = Date.now()) {
      return isUrgent(item) ? 0 : Math.max(0, nextAt - now);
    },
    // Whether `item` should be given up for now instead of read.
    blocked(item, now = Date.now()) {
      return !isUrgent(item) && now < limitedUntil;
    },
  };
}

// HTTP answers that mean 「slow down」.
export const isRateLimit = (status) => status === 429;
