import { useCallback, useEffect, useRef, useState } from 'react';
import { parseThreadsUrl } from './threads';
import { saveAll } from './download';
import { markSaved, remaining, resumable, startPlan } from './downloadPlan';
import { logError } from './errorLog';
import { canAdvance, enqueue } from './queueModel';
import { buzz } from './collection/ui/base';

const RETRY = { kind: 'retry', label: '再試一次' };
// What the download pill says when the post couldn't be read (FetchError kinds).
const READ_ERROR = {
  login: { title: '需要登入 Threads', message: '登入後會自動繼續下載。', action: { kind: 'login', label: '登入 Threads' } },
  invalid: { title: '找不到貼文，可能已刪除或不公開', action: RETRY },
  limited: { title: 'Threads 暫時限制讀取，晚點再試', action: RETRY },
  timeout: { title: '讀取逾時', message: '請確認網路，再試一次。', action: RETRY },
  parse: { title: '暫時讀不到貼文內容', action: RETRY },
};
const OFFLINE = { title: '無法開啟貼文', message: '請檢查網路連線。', action: RETRY };

// Drives downloads one at a time: read the post, let the user pick carousel items,
// then save the media. Requests that arrive while one is in progress wait in a
// queue and run in order.
// `readPost(url)`: the collection's reader (its WebView is already warm), resolves
// to { code, author, caption, media }.
// `state.phase` is one of idle | loading | choosing | saving | done | error.
// `onSaved(entry)` receives a history entry after every successful save.
// `onDone(result)` gets the 'done' state once a save leaves nothing else to run
// (when a queued request starts right away, its result is never shown).
export function useDownloader({ readPost, onSaved, onDone }) {
  const [state, setStateRaw] = useState({ phase: 'idle' });
  const [queued, setQueued] = useState(0);
  const last = useRef(null); // { url, fromShare } of the current/latest request, for retry
  const plan = useRef(null); // what is left of the current/latest save (downloadPlan.js)
  const saveRef = useRef(null); // save(), for run() which is defined before it
  const callbacks = useRef({ readPost, onSaved, onDone });
  // Mirrors of state that callbacks need synchronously (e.g. a share arriving mid-download).
  const phaseRef = useRef('idle');
  const queueRef = useRef([]);

  useEffect(() => {
    callbacks.current = { readPost, onSaved, onDone };
  }, [readPost, onSaved, onDone]);

  const setState = useCallback((next) => {
    phaseRef.current = next.phase;
    setStateRaw(next);
  }, []);

  const setQueue = useCallback((next) => {
    queueRef.current = next;
    setQueued(next.length);
  }, []);

  const fail = useCallback(
    (error) => {
      setState({ phase: 'error', ...error });
      buzz('error');
    },
    [setState],
  );

  // The post's media is known: go on with a save that broke off, let the user
  // pick, or save the single item.
  const open = useCallback(
    (post) => {
      if (resumable(plan.current, post)) saveRef.current(post);
      else if (post.media.length > 1) setState({ phase: 'choosing', post });
      else {
        plan.current = startPlan(post.code, 1, [0]);
        saveRef.current(post);
      }
    },
    [setState],
  );

  // `known`: the post's details from a recently read card (knownPost.js), so its
  // media downloads without loading the page again.
  const run = useCallback(
    async (post, fromShare, known = null) => {
      last.current = { url: post.url, fromShare };
      if (known) {
        open({ ...known, known: true });
        return;
      }
      setState({ phase: 'loading' });
      let found;
      try {
        found = await callbacks.current.readPost(post.url);
      } catch (e) {
        fail(READ_ERROR[e.kind] || OFFLINE);
        return;
      }
      if (!found.media.length) fail({ title: '這篇貼文沒有影片或圖片' });
      else {
        const url = found.author ? `https://www.threads.com/@${found.author}/post/${found.code}` : post.url;
        open({ ...found, url });
      }
    },
    [fail, open, setState],
  );

  // Starts the next queued request, if any and if nothing is running.
  const advance = useCallback(() => {
    if (!canAdvance(phaseRef.current, false)) return;
    const [next, ...rest] = queueRef.current;
    if (!next) return;
    setQueue(rest);
    plan.current = null;
    run(parseThreadsUrl(next.url), next.fromShare, next.known);
  }, [run, setQueue]);

  // `fromShare`: the request came from the share menu, so the app can send the
  // user straight back to Threads once everything is done.
  // Returns 'started', 'queued', 'duplicate' (already running or waiting), or 'invalid'.
  const start = useCallback(
    (text, { fromShare = false, known = null } = {}) => {
      const post = parseThreadsUrl(text);
      const busy = ['loading', 'choosing', 'saving'].includes(phaseRef.current);
      if (!post) {
        // Don't wipe out a running download's status for a bad link.
        if (!busy) fail({ title: '這不是 Threads 貼文連結', message: '請確認連結是從 Threads 分享或複製的。' });
        return 'invalid';
      }
      if (busy) {
        const next = enqueue(queueRef.current, { url: post.url, fromShare, known }, last.current?.url);
        if (next === queueRef.current) return 'duplicate';
        setQueue(next);
        return 'queued';
      }
      plan.current = null;
      run(post, fromShare, known);
      return 'started';
    },
    [fail, run, setQueue],
  );

  // Reads the post again (for fresh links) and saves what is still missing.
  const retry = useCallback(() => {
    if (last.current) run(parseThreadsUrl(last.current.url), last.current.fromShare);
  }, [run]);

  // Leave a failed request behind and move on to the next queued one.
  const skip = useCallback(() => {
    setState({ phase: 'idle' });
    advance();
  }, [advance, setState]);

  const save = useCallback(
    async (post) => {
      const fromShare = !!last.current?.fromShare;
      const total = plan.current.picks.length;
      const progress = () => setState({ phase: 'saving', done: plan.current.saved.length, total });
      try {
        progress();
        await saveAll(post.code, post.media, remaining(plan.current), (i) => {
          plan.current = markSaved(plan.current, i);
          if (plan.current.saved.length < total) progress();
        });
        const videos = plan.current.picks.filter((i) => post.media[i].type === 'video').length;
        const counts = { videos, images: total - videos };
        const result = { phase: 'done', ...counts, author: post.author, fromShare };
        plan.current = null;
        setState(result);
        buzz('success');
        callbacks.current.onSaved?.({ code: post.code, url: post.url, author: post.author, caption: post.caption, ...counts, savedAt: Date.now() });
        advance();
        if (phaseRef.current === 'done') callbacks.current.onDone?.(result);
      } catch (e) {
        // The card's media links may have expired: read the page for fresh ones.
        if (post.known && !e.permission) {
          run(parseThreadsUrl(post.url), fromShare);
          return;
        }
        logError('下載失敗', e);
        fail({ title: e.permission ? e.message : '下載失敗', message: e.message, action: RETRY });
      }
    },
    [advance, fail, run, setState],
  );

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  // Carousel picker results: indexes into state.post.media.
  const choose = useCallback(
    (indexes) => {
      if (state.phase !== 'choosing') return;
      plan.current = startPlan(state.post.code, state.post.media.length, indexes);
      save(state.post);
    },
    [state, save],
  );

  const cancelChoice = useCallback(() => {
    setState({ phase: 'idle' });
    advance();
  }, [advance, setState]);

  return { state, queued, start, retry, skip, choose, cancelChoice };
}
