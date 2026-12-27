import { useCallback, useRef, useState } from 'react';
import { parseThreadsUrl } from '../threads';
import { fetchedFields, mergeTags, newId } from './collectionModel';
import { saveCover } from './covers';
import { PRIORITY } from './fetchQueue';
import { missFields, unmissFields } from './goneModel';
import { mergeNote } from './noteModel';
import { deleteOriginals } from './originals';
import { autoTags } from './tagRules';

// Reading posts from Threads into saved cards: new links, retries, refreshes.
// `s`: the store's shared state (store.js). `fetcher`: usePostFetcher().
// `onRead(id)`: a card's details just came in.
export function useReading(s, fetcher, onRead) {
  const { repo, postsRef, tagsRef, rulesRef, addAlias, setPosts, patch, notice } = s;
  // postId → [{ tagId, rule }]: the rules that matched a newly saved post when it
  // finished loading, so the save sheet can show those tags as picked and why.
  const [ruleHits, setRuleHits] = useState({});
  const missedAt = useRef(new Map()); // postId → when this session first missed it (goneModel.js)

  // The tags a newly saved post gets from the rules, on top of the tags it has
  // right now (the user may have picked some while it loaded). Null = no change.
  const ruleTagsOnLoad = useCallback(
    (id, fields) => {
      const current = postsRef.current.find((p) => p.id === id);
      if (!current || !rulesRef.current.length) return null;
      const { hits, tagIds } = autoTags({ ...current, ...fields }, rulesRef.current, tagsRef.current);
      if (hits.length) setRuleHits((m) => ({ ...m, [id]: hits }));
      return tagIds;
    },
    [postsRef, rulesRef, tagsRef],
  );

  // Earlier failures that a later fetch showed were the reader breaking, not
  // deleted posts or a logged-out page (see fetchHealth.js).
  const relabelAsParse = useCallback(
    async (urls = []) => {
      for (const url of urls) {
        for (const p of postsRef.current.filter((x) => x.url === url)) {
          const fields = p.status === 'failed' ? p.error !== 'parse' && { error: 'parse' } : unmissFields(p);
          if (fields) await patch(p.id, fields);
        }
      }
    },
    [postsRef, patch],
  );

  // A saved card couldn't be refreshed: it stays as it is, but a post that keeps
  // coming back empty is marked 原貼文已刪除.
  const noteMiss = useCallback(
    async (id) => {
      const post = postsRef.current.find((p) => p.id === id);
      const now = Date.now();
      const fields = post && missFields(post, { now, firstMissAt: missedAt.current.get(id) });
      if (!fields) return;
      if (fields.error) missedAt.current.set(id, now);
      await patch(id, fields);
    },
    [postsRef, patch],
  );

  // The fetcher hook returns a new object on every render; depend on its stable
  // fetchPost so runFetch (and retry, refresh, addFromUrl… built on it) keep
  // their identity and memoised screens don't re-render for nothing.
  const { fetchPost, noteLogin } = fetcher;
  // `resumed`: nobody is waiting for this one right now (fetchPace.js).
  const runFetch = useCallback(
    async (id, { resumed = false } = {}) => {
      const post = postsRef.current.find((p) => p.id === id);
      if (!post) return;
      const background = post.status === 'ready' || post.status === 'sourceDeleted';
      // What the user is waiting for is read first (fetchQueue.js).
      const priority = background ? PRIORITY.low : resumed ? PRIORITY.normal : PRIORITY.high;
      const fresh = !background && !post.fetchedAt; // newly saved (or its first try failed)
      try {
        const data = await fetchPost(post.url, { priority });
        const fields = fetchedFields(data);
        const now = postsRef.current.find((p) => p.id === id);
        const existing = postsRef.current.find((p) => p.code === data.code && p.id !== id);
        if (existing) {
          // A share link (code unknown until now) pointed at a post that's already
          // saved: the card kept is the old one, with the tags and note added here.
          const merged = mergeTags(existing.tagIds, now?.tagIds || []);
          const note = mergeNote(existing.note, now?.note);
          addAlias(id, existing.id);
          setPosts((list) =>
            list.filter((p) => p.id !== id).map((p) => (p.id === existing.id ? { ...p, ...fields, note, tagIds: merged } : p)),
          );
          await repo.current.updatePost(existing.id, { ...fields, note });
          await repo.current.setPostTags(existing.id, merged);
          await repo.current.deletePost(id);
          notice({ kind: 'duplicate', id: existing.id });
          return;
        }
        // Kept files match the media by position; different media, different files.
        if (now?.originals?.length && now.media.length !== fields.media.length) {
          deleteOriginals(now.code);
          fields.originals = [];
        }
        // Rule tags land in the same update as the post's details, so the save
        // sheet never draws the post as ready without them.
        const ruleTags = fresh ? ruleTagsOnLoad(id, fields) : null;
        await patch(id, ruleTags ? { ...fields, tagIds: ruleTags } : fields);
        if (ruleTags) await repo.current.setPostTags(id, postsRef.current.find((p) => p.id === id)?.tagIds || ruleTags);
        const cover = await saveCover(data.code, data.media[0]?.poster);
        if (cover) await patch(id, { cover });
        onRead?.(id);
      } catch (e) {
        await relabelAsParse(e.reclassify);
        if (background) {
          if (e.kind === 'invalid') await noteMiss(id);
          return;
        }
        await patch(id, { status: 'failed', error: e.kind || 'network' });
        notice({ kind: e.kind === 'login' || e.kind === 'limited' ? e.kind : 'failed', id });
      }
    },
    [fetchPost, patch, setPosts, relabelAsParse, noteMiss, ruleTagsOnLoad, onRead, repo, postsRef, addAlias, notice],
  );

  // Saves a link right away as a "loading" card and fetches its details.
  // Returns { status: 'added' | 'exists' | 'invalid', id }.
  const addFromUrl = useCallback(
    async (text) => {
      const parsed = parseThreadsUrl(text);
      if (!parsed) return { status: 'invalid' };
      const existing = parsed.code && postsRef.current.find((p) => p.code === parsed.code);
      if (existing) return { status: 'exists', id: existing.id };
      const post = {
        id: newId('p'),
        code: parsed.code,
        url: parsed.url,
        author: '',
        caption: '',
        media: [],
        cover: null,
        status: 'loading',
        featured: false,
        downloaded: false,
        savedAt: Date.now(),
        fetchedAt: null,
        note: '',
        originals: [],
        tagIds: [],
      };
      setPosts((list) => [post, ...list]);
      await repo.current.insertPost(post);
      runFetch(post.id);
      return { status: 'added', id: post.id };
    },
    [runFetch, setPosts, repo, postsRef],
  );

  const retry = useCallback(
    async (id, options) => {
      await patch(id, { status: 'loading', error: null });
      runFetch(id, options);
    },
    [patch, runFetch],
  );

  // Retries the failed cards `which` picks. They go into the fetcher's
  // one-at-a-time queue in wall order, with a pause between pages, so this never
  // opens a burst of them. Returns how many were queued.
  const retryFailed = useCallback(
    async (which = () => true) => {
      const ids = postsRef.current.filter((p) => p.status === 'failed' && which(p)).map((p) => p.id);
      for (const id of ids) await retry(id, { resumed: true });
      return ids.length;
    },
    [postsRef, retry],
  );
  const retryAllFailed = useCallback(() => retryFailed(), [retryFailed]);

  // Called once the login sheet reports a working session.
  const retryLoginFailures = useCallback(() => {
    noteLogin();
    retryFailed((p) => p.error === 'login');
  }, [retryFailed, noteLogin]);

  // Re-reads a saved post (fresh media links) without turning its card into a skeleton.
  const refresh = useCallback((id) => runFetch(id), [runFetch]);

  // For the downloader: the post behind a link, read ahead of everything else.
  const readPost = useCallback((url) => fetchPost(url, { priority: PRIORITY.high }), [fetchPost]);

  return { ruleHits, runFetch, addFromUrl, retry, retryAllFailed, retryLoginFailures, refresh, readPost };
}
