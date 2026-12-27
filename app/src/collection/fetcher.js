import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { collectScript } from '../injected';
import { extractPost, isThreadsPage, parseThreadsUrl } from '../threads';
import { logError } from '../errorLog';
import { FetchError } from './fetchError';
import { createHealthTracker } from './fetchHealth';
import { PRIORITY, enqueue, requeueFront, shouldPreempt } from './fetchQueue';
import { createPacer, isRateLimit } from './fetchPace';
import { createSpeedTracker } from './fetchSpeed';

export { FetchError };

const TIMEOUT_MS = 30000;
const BLANK = 'about:blank';
// How often one post is started over because Android closed the page's process.
const MAX_RESTARTS = 2;

// Reads posts one at a time in a hidden WebView that uses the user's own Threads
// session. fetchPost(url) resolves to { code, url, author, caption, media }, or
// rejects with a FetchError whose kind comes from fetchHealth.js (which also
// spots a run of empty pages that suggests Threads changed its markup).
// noteLogin(): the login sheet just reported a working session.
//
// Speed: the WebView is created once, when the app starts, and kept for every
// read (a new one per post cost its start-up each time), and it goes back to a
// blank page between reads so a post's videos don't keep playing in the
// background. The collector (injected.js) is injected while the page loads and
// reads the post as soon as the HTML is parsed, without waiting for images.
// Posts nobody is waiting for are read with a pause in between (fetchPace.js).
// Android may close the page's process while the app is in the background; the
// WebView is then built anew (`gen`) and the post it was reading started over.
// `speed` keeps how long recent reads took (fetchSpeed.js), shown in 設定.
export function usePostFetcher() {
  const queue = useRef([]);
  const [health] = useState(createHealthTracker);
  const [speed] = useState(createSpeedTracker);
  const [pacer] = useState(createPacer);
  const waiting = useRef(null); // timer until the next background read
  const current = useRef(null); // { post, resolve, reject, nonce }
  const [job, setJob] = useState(null);
  // The WebView itself; a new number builds a new one.
  const [gen, setGen] = useState(0);
  // What the WebView shows. `n` changes only to reload the same address (the
  // same post read twice in a row), since an unchanged source doesn't reload.
  const [page, setPage] = useState({ uri: BLANK, n: 0 });
  const webRef = useRef(null);

  const pumpRef = useRef(null);
  const pump = useCallback(() => {
    if (current.current) return;
    clearTimeout(waiting.current);
    while (queue.current.length) {
      const [item, ...rest] = queue.current;
      if (pacer.blocked(item)) {
        queue.current = rest;
        item.reject(health.record({ type: 'error', kind: 'limited' }));
        continue;
      }
      const wait = pacer.delay(item);
      if (wait > 0) {
        // The queue is sorted, so nothing behind this one is more urgent. A post
        // the user saves meanwhile goes to the front and pumps again.
        waiting.current = setTimeout(() => pumpRef.current(), wait);
        break;
      }
      queue.current = rest;
      const post = parseThreadsUrl(item.url);
      if (!post) {
        item.reject(health.record({ type: 'error', kind: 'invalid' }));
        continue;
      }
      const next = { ...item, post, nonce: Date.now(), restarts: 0 };
      current.current = next;
      setJob(next);
      setPage((p) => ({ uri: post.url, n: p.uri === post.url ? p.n + 1 : p.n }));
      return;
    }
    setPage((p) => (p.uri === BLANK ? p : { uri: BLANK, n: p.n }));
  }, [health, pacer]);
  useEffect(() => {
    pumpRef.current = pump;
    return () => clearTimeout(waiting.current);
  }, [pump]);

  // Opens the current post's page again, in a new WebView if `fresh`.
  const restart = useCallback((fresh) => {
    const j = current.current;
    if (fresh) setGen((g) => g + 1);
    if (!j) return;
    const next = { ...j, nonce: Date.now(), restarts: j.restarts + 1 };
    current.current = next;
    setJob(next);
    setPage((p) => ({ uri: next.post.url, n: p.n + 1 }));
  }, []);

  const finish = useCallback(
    (error, result) => {
      const j = current.current;
      if (!j) return;
      current.current = null;
      setJob(null);
      pacer.noteRead();
      if (error) j.reject(error);
      else {
        speed.record(Date.now() - j.nonce);
        j.resolve(result);
      }
      pump();
    },
    [pump, speed, pacer],
  );

  // `priority` (fetchQueue.js): a post the user is waiting for goes ahead of
  // background refreshes, and interrupts one that is being read (it is read
  // again afterwards; a late reply from its page is dropped by its nonce).
  const fetchPost = useCallback(
    (url, { priority = PRIORITY.low } = {}) =>
      new Promise((resolve, reject) => {
        const item = { url, resolve, reject, priority };
        const running = current.current;
        if (shouldPreempt(running, item)) {
          const { url: u, resolve: res, reject: rej, priority: pr } = running;
          queue.current = requeueFront(queue.current, { url: u, resolve: res, reject: rej, priority: pr });
          current.current = null;
          setJob(null);
          pacer.noteRead();
        }
        queue.current = enqueue(queue.current, item);
        pump();
      }),
    [pump, pacer],
  );

  useEffect(() => {
    if (!job) return;
    const timer = setTimeout(() => {
      // A page that never answered may be stuck for good: the next post gets a new one.
      logError('讀取逾時', job.post.url);
      setGen((g) => g + 1);
      finish(health.record({ type: 'error', kind: 'timeout' }));
    }, TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [job, finish, health]);

  // Android freezes the page and this timer while the app is in the background
  // (right after a share it always is). Back in front, the post is started over
  // instead of being given up for a wait nobody had.
  useEffect(() => {
    let away = AppState.currentState === 'background';
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') away = true;
      else if (next === 'active' && away) {
        away = false;
        restart(false);
      }
    });
    return () => sub.remove();
  }, [restart]);

  const onGone = useCallback(() => {
    const j = current.current;
    logError('讀取頁面被系統關閉', j?.post.url);
    if (j && j.restarts >= MAX_RESTARTS) {
      setGen((g) => g + 1);
      finish(health.record({ type: 'error', kind: 'network' }));
    } else restart(true);
  }, [restart, finish, health]);

  const onHttpError = useCallback((event) => {
    if (!current.current || !isRateLimit(event.nativeEvent.statusCode)) return;
    pacer.noteLimited();
    logError('Threads 限制讀取', `HTTP ${event.nativeEvent.statusCode}`);
    finish(health.record({ type: 'error', kind: 'limited' }));
  }, [finish, health, pacer]);

  const inject = useCallback(() => {
    const j = current.current;
    if (j) webRef.current?.injectJavaScript(collectScript(j.post.id, j.post.code, String(j.nonce), j.nonce));
  }, []);

  const onMessage = useCallback((event) => {
    const j = current.current;
    let data;
    try {
      data = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (!j || data.id !== j.post.id || data.nonce !== String(j.nonce)) return;
    // Only a Threads page's content is trusted (a redirect may land elsewhere).
    if (!isThreadsPage(event.nativeEvent.url)) data = { ...data, json: [], videos: [] };
    const found = data.code ? extractPost(data.json, data.code, data.videos) : null;
    if (!found || (!found.found && !found.media.length)) {
      // structural: the page had JSON about this post but we couldn't read the post out of it.
      const outcome = data.loggedOut
        ? { type: 'loggedOut' }
        : { type: 'miss', url: j.url, structural: !!found && data.json.length > 0 };
      finish(health.record(outcome));
      return;
    }
    health.record({ type: 'ok' });
    finish(null, { code: data.code, url: j.post.url, author: found.author, caption: found.caption, media: found.media });
  }, [finish, health]);
  const onError = useCallback(() => current.current && finish(health.record({ type: 'error', kind: 'network' })), [finish, health]);

  // Memoised: the store puts this element in its context value, which would
  // otherwise change on every render of the provider.
  const webView = useMemo(() => (
    <WebView
      key={`${gen}.${page.n}`}
      ref={webRef}
      source={{ uri: page.uri }}
      onLoadProgress={inject}
      onLoadEnd={inject}
      onMessage={onMessage}
      onError={onError}
      onHttpError={onHttpError}
      onRenderProcessGone={onGone}
      onContentProcessDidTerminate={onGone}
      sharedCookiesEnabled
      style={styles.hidden}
      // The library wraps the page in a flex: 1 container; without hiding that too
      // it took half the screen while a post was being read.
      containerStyle={styles.hidden}
    />
  ), [gen, page, inject, onMessage, onError, onHttpError, onGone]);

  const noteLogin = useCallback(() => health.noteLogin(), [health]);
  const noteLogout = useCallback(() => {
    health.noteLogout();
    setGen((g) => g + 1); // the page in memory still belongs to the old session
  }, [health]);

  return { fetchPost, webView, busy: !!job, noteLogin, noteLogout, speed };
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
