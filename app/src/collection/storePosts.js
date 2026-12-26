import { useCallback, useEffect, useRef } from 'react';
import { applyTagDiff, removePosts, restorePosts } from './batch';
import { deleteCover } from './covers';
import { mergeNote, normalizeNote } from './noteModel';
import { deleteOriginals } from './originals';

// Keep a deleted card's files around this long so 復原 can bring it back.
const UNDO_MS = 8000;

const sameTags = (a, b) => a.length === b.length && a.every((id) => b.includes(id));

// What the user does to saved cards: tags, 精選, note, delete and undo, one or
// many at once. `s`: the store's shared state (store.js). `onFeatured(id)`: a card
// was just set as 精選.
export function usePostActions(s, onFeatured) {
  const { repo, postsRef, aliases, setPosts, patch, pushRecentTags } = s;
  const deleted = useRef(null);
  const featuredRef = useRef(onFeatured);
  useEffect(() => {
    featuredRef.current = onFeatured;
  }, [onFeatured]);

  const setPostTags = useCallback(
    async (id, tagIds) => {
      const target = aliases.current[id] || id;
      setPosts((list) => list.map((p) => (p.id === target ? { ...p, tagIds } : p)));
      await repo.current.setPostTags(target, tagIds);
      if (tagIds.length) await pushRecentTags(tagIds);
    },
    [aliases, repo, setPosts, pushRecentTags],
  );

  // Explicit value (the 翻翻 deck sets 精選 and its undo puts the old value back).
  const setFeatured = useCallback(
    async (id, featured) => {
      const post = postsRef.current.find((p) => p.id === id);
      if (!post || !!post.featured === !!featured) return;
      await patch(id, { featured: !!featured });
      if (featured) featuredRef.current?.(id);
    },
    [postsRef, patch],
  );

  const toggleFeatured = useCallback(
    (id) => setFeatured(id, !postsRef.current.find((p) => p.id === id)?.featured),
    [postsRef, setFeatured],
  );

  const setFeaturedMany = useCallback(
    async (ids, featured) => {
      for (const id of ids) await setFeatured(id, featured);
    },
    [setFeatured],
  );

  const markDownloaded = useCallback(
    async (code) => {
      for (const p of postsRef.current.filter((x) => x.code === code && !x.downloaded)) {
        await patch(p.id, { downloaded: true });
      }
    },
    [postsRef, patch],
  );

  // The files of cards that are gone for good; a post saved again meanwhile
  // uses the same files, so those stay.
  const dropFiles = useCallback(
    (removed) => {
      for (const { post } of removed) {
        if (post.code && postsRef.current.some((p) => p.code === post.code)) continue;
        deleteCover(post.cover);
        if (post.originals?.length) deleteOriginals(post.code);
      }
    },
    [postsRef],
  );

  // Deletes one or many cards. The last delete (all its cards) can be undone
  // with undoRemove until the next delete or UNDO_MS; files stay on disk until then.
  // Returns how many cards were removed.
  const removeMany = useCallback(
    async (ids) => {
      const { kept, removed } = removePosts(postsRef.current, ids);
      if (!removed.length) return 0;
      if (deleted.current) {
        clearTimeout(deleted.current.timer);
        dropFiles(deleted.current.removed);
      }
      const timer = setTimeout(() => {
        dropFiles(removed);
        deleted.current = null;
      }, UNDO_MS);
      deleted.current = { removed, timer };
      setPosts(() => kept);
      for (const { post } of removed) await repo.current.deletePost(post.id);
      return removed.length;
    },
    [postsRef, repo, setPosts, dropFiles],
  );
  const remove = useCallback((id) => removeMany([id]), [removeMany]);

  const undoRemove = useCallback(async () => {
    const d = deleted.current;
    if (!d) return;
    clearTimeout(d.timer);
    deleted.current = null;
    // A post may have been saved again in the meantime; then there's nothing to restore for it.
    const back = d.removed.filter((r) => !(r.post.code && postsRef.current.some((p) => p.code === r.post.code)));
    setPosts((list) => restorePosts(list, back));
    for (const { post } of back) await repo.current.insertPost(post);
  }, [postsRef, repo, setPosts]);

  // 批次選取. `diff`: { add, remove } tag ids from the tri-state picker (batch.js);
  // posts whose tags don't actually change aren't written. Returns how many changed.
  const setTagsMany = useCallback(
    async (ids, diff) => {
      const before = postsRef.current;
      const after = applyTagDiff(before, ids, diff).map((p, i) => (sameTags(p.tagIds, before[i].tagIds) ? before[i] : p));
      const changed = after.filter((p, i) => p !== before[i]);
      setPosts(() => after);
      for (const p of changed) await repo.current.setPostTags(p.id, p.tagIds);
      if (diff.add.length) await pushRecentTags(diff.add);
      return changed.length;
    },
    [postsRef, repo, setPosts, pushRecentTags],
  );

  // 個人筆記. `merge`: add to an existing note instead of replacing it (the save
  // sheet's 「加一句筆記…」 for a link that turned out to be saved already).
  const setNote = useCallback(
    async (id, text, { merge = false } = {}) => {
      const target = aliases.current[id] || id;
      const post = postsRef.current.find((p) => p.id === target);
      if (!post) return;
      const note = merge ? mergeNote(post.note, text) : normalizeNote(text);
      if (note !== (post.note || '')) await patch(target, { note });
    },
    [aliases, postsRef, patch],
  );

  return { setPostTags, setFeatured, toggleFeatured, setFeaturedMany, markDownloaded, removeMany, remove, undoRemove, setTagsMany, setNote };
}
