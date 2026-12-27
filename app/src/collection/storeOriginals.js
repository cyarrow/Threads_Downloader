import { useCallback, useRef, useState } from 'react';
import { deleteAllOriginals, originalsSize, saveOriginal } from './originals';
import { missingOriginals, wantsOriginals } from './originalsModel';

// Cards whose files are fetched per launch, beyond what the user just marked.
const PER_LAUNCH = 10;

// 精選保存原檔: while the option is on, the pictures and videos of 精選 posts are
// kept on the phone (originals.js), one post at a time in the background. A post
// whose links have expired is read again once per session, then tried again.
// `s`: the store's shared state (store.js). `reread(id)`: refresh a card; its
// arrival calls `keep` again.
export function useOriginals(s, reread) {
  const { repo, postsRef, patch } = s;
  const [on, setOnState] = useState(false);
  const onRef = useRef(false);
  const tail = useRef(Promise.resolve());
  const tried = useRef(new Set());

  const keepNow = useCallback(
    async (id) => {
      const post = postsRef.current.find((p) => p.id === id);
      if (!onRef.current || !post || !wantsOriginals(post)) return;
      const files = post.media.map((_, i) => post.originals?.[i] || null);
      for (const i of missingOriginals(post)) files[i] = await saveOriginal(post.code, i, post.media[i]);
      const after = postsRef.current.find((p) => p.id === id);
      // Turned off, deleted or re-read with other media while this was downloading.
      if (!onRef.current || !after || after.media.length !== files.length) return;
      if (files.some(Boolean)) await patch(id, { originals: files });
      if (files.some((f) => !f) && after.status === 'ready' && !tried.current.has(id)) {
        tried.current.add(id);
        reread.current?.(id);
      }
    },
    [postsRef, patch, reread],
  );

  const keep = useCallback(
    (id) => {
      tail.current = tail.current.then(() => keepNow(id)).catch(() => {});
    },
    [keepNow],
  );

  const keepSome = useCallback(
    (max) => postsRef.current.filter(wantsOriginals).slice(0, max).forEach((p) => keep(p.id)),
    [postsRef, keep],
  );

  // At launch, once the collection has loaded.
  const start = useCallback(
    (enabled) => {
      onRef.current = enabled;
      setOnState(enabled);
      if (enabled) keepSome(PER_LAUNCH);
    },
    [keepSome],
  );

  const setOn = useCallback(
    async (value) => {
      onRef.current = value;
      setOnState(value);
      await repo.current?.setMeta('keep_originals', value ? '1' : '0');
      if (value) keepSome(Infinity);
    },
    [repo, keepSome],
  );

  // Frees the space. Posts whose source is gone keep theirs only by not clearing.
  const clear = useCallback(async () => {
    await setOn(false);
    deleteAllOriginals();
    for (const p of postsRef.current.filter((x) => x.originals?.length)) await patch(p.id, { originals: [] });
  }, [postsRef, patch, setOn]);

  return { on, setOn, clear, keep, start, size: originalsSize };
}
