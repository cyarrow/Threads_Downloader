// When a saved card's post counts as 「原貼文已刪除或不公開」. One empty page isn't
// enough: Threads hiccups, and a changed page looks the same at first (see
// fetchHealth.js). The first miss is only noted on the card (`error`), the second
// one, at least MIN_GAP_MS later, marks it. Reading the post again clears both,
// and a run of misses that turns out to be the reader's fault takes the mark back.
// Pure: Node-testable.

export const MISSED_ONCE = 'missed';
export const MIN_GAP_MS = 10 * 60 * 1000;

// Fields to write on a saved card whose refresh came back 'invalid', or null.
// `firstMissAt`: when this session noted the first miss (undefined = earlier session).
export function missFields(post, { now, firstMissAt }) {
  if (post.status === 'sourceDeleted') return null;
  if (post.error !== MISSED_ONCE) return { error: MISSED_ONCE };
  if (firstMissAt !== undefined && now - firstMissAt < MIN_GAP_MS) return null;
  return { status: 'sourceDeleted' };
}

// Fields that undo it once the misses turn out to be a broken reader, or null.
export function unmissFields(post) {
  if (post.status === 'sourceDeleted') return { status: 'ready', error: null };
  return post.status === 'ready' && post.error === MISSED_ONCE ? { error: null } : null;
}
