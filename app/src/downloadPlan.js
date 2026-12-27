// What is left to save of one download, so 再試一次 after a failure half-way goes
// on with the missing files instead of saving the finished ones to the album
// again. `picks`: indexes into the post's media the user chose; `saved`: the ones
// already in the album. Pure: Node-testable.

export function startPlan(code, count, picks) {
  return { code, count, picks: [...picks], saved: [] };
}

export function markSaved(plan, index) {
  return plan.saved.includes(index) ? plan : { ...plan, saved: [...plan.saved, index] };
}

export const remaining = (plan) => plan.picks.filter((i) => !plan.saved.includes(i));

// The unfinished plan for `post` (read again, with fresh links), or null when it
// doesn't apply: another post, or its media changed since.
export function resumable(plan, post) {
  if (!plan || !post || plan.code !== post.code || plan.count !== post.media.length) return null;
  return remaining(plan).length ? plan : null;
}

// Runs `prepare(i)` for up to `width` items at once and `commit(i, prepared)`
// strictly one after another in order: files download side by side but land in the
// album in the post's order. Stops at the first failure; items whose turn came
// before it are committed. `discard(prepared)` cleans up what was prepared but
// not committed.
export async function pipeline(count, width, { prepare, commit, discard }) {
  const slots = new Array(count);
  let started = 0;
  const launch = () => {
    if (started >= count) return;
    const i = started++;
    slots[i] = prepare(i);
    slots[i].catch(() => {}); // handled when its turn comes
  };
  for (let k = 0; k < width; k++) launch();
  for (let i = 0; i < count; i++) {
    try {
      const ready = await slots[i];
      launch();
      await commit(i, ready);
    } catch (error) {
      const rest = slots.slice(i + 1, started);
      started = count;
      for (const r of await Promise.allSettled(rest)) if (r.status === 'fulfilled') discard?.(r.value);
      throw error;
    }
  }
}
