import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { logError } from '../errorLog';
import { loadHistory } from '../history';
import { DEFAULT_TAGS, needsRefresh, newId, postFromHistory, pushRecent } from './collectionModel';
import { usePostFetcher } from './fetcher';
import { openRepo } from './openRepo';
import { guardRepo } from './safeRepo';
import { useBackupActions } from './storeBackup';
import { useOriginals } from './storeOriginals';
import { usePostActions } from './storePosts';
import { useReading } from './storeReading';
import { useTagActions } from './storeTags';
import { misplacedTags } from './tagModel';
import { DEFAULT_THEME, normalizeThemeId } from './themes';
import { ThemeProvider } from './tokens';

const CollectionContext = createContext(null);

// How many old/migrated cards to refresh in the background per launch.
const BACKGROUND_REFRESH_MAX = 30;

const readRecent = async (r, tags) => {
  let ids = [];
  try {
    ids = JSON.parse((await r.getMeta('recent')) || '[]');
  } catch {
    // Damaged value: start over.
  }
  return ids.filter((id) => tags.some((t) => t.id === id));
};

// First launch: default tags, then old download history → cards.
async function seed(r) {
  if (!(await r.getMeta('seeded'))) {
    let t = 0;
    for (const tag of DEFAULT_TAGS) {
      await r.insertTag({ id: newId('t'), name: tag.name, parentId: null, color: tag.color, createdAt: Date.now() + t++ });
    }
    await r.setMeta('seeded', '1');
  }
  if (!(await r.getMeta('migrated_history'))) {
    const seen = new Set();
    for (const entry of await loadHistory()) {
      if (!entry.code || seen.has(entry.code) || (await r.findByCode(entry.code))) continue;
      seen.add(entry.code);
      await r.insertPost(postFromHistory(entry));
    }
    await r.setMeta('migrated_history', '1');
  }
}

// Owns the saved posts and tags: persists them (SQLite on device) and hands them,
// with everything that changes them, to the screens. The actions live next door:
//   storeReading.js   reading posts from Threads (new links, retries, refreshes)
//   storePosts.js     tags, 精選, notes, delete and undo
//   storeTags.js      標籤管理, 自動標籤規則
//   storeBackup.js    匯出 / 匯入 / 自動備份
//   storeOriginals.js 精選保存原檔
// `onNotice({ kind, ... })` reports things the UI should tell the user:
// 'duplicate', 'login', 'limited', 'failed', 'saveFailed'.
export function CollectionProvider({ children, onNotice }) {
  const fetcher = usePostFetcher();
  const repo = useRef(null);
  const postsRef = useRef([]);
  const tagsRef = useRef([]);
  const rulesRef = useRef([]);
  const recentRef = useRef([]);
  const aliases = useRef({}); // placeholder id → id of the card it turned out to duplicate
  const noticeRef = useRef(onNotice);
  const [posts, setPostsState] = useState([]);
  const [tags, setTagsState] = useState([]);
  const [rules, setRulesState] = useState([]);
  const [recent, setRecentState] = useState([]);
  const [downloadToo, setDownloadTooState] = useState(false);
  const [quickSave, setQuickSaveState] = useState(true); // 分享時用快速面板 (default on)
  const [theme, setThemeState] = useState(DEFAULT_THEME); // 設定 › 主題
  const [ready, setReady] = useState(false);
  // Set when the collection couldn't be opened; `attempt` tries again.
  const [loadError, setLoadError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    noticeRef.current = onNotice;
  }, [onNotice]);

  // Each list has a ref (what the actions read, always current) and state (what is drawn).
  const setPosts = useCallback((fn) => {
    postsRef.current = fn(postsRef.current);
    setPostsState(postsRef.current);
  }, []);
  const setTags = useCallback((fn) => {
    tagsRef.current = fn(tagsRef.current);
    setTagsState(tagsRef.current);
  }, []);
  const setRules = useCallback((fn) => {
    rulesRef.current = fn(rulesRef.current);
    setRulesState(rulesRef.current);
  }, []);
  const setRecent = useCallback((fn) => {
    recentRef.current = fn(recentRef.current);
    setRecentState(recentRef.current);
  }, []);
  const patch = useCallback(
    async (id, fields) => {
      setPosts((list) => list.map((p) => (p.id === id ? { ...p, ...fields } : p)));
      await repo.current.updatePost(id, fields);
    },
    [setPosts],
  );
  const pushRecentTags = useCallback(
    async (ids) => {
      setRecent((list) => pushRecent(list, ids));
      await repo.current.setMeta('recent', JSON.stringify(recentRef.current));
    },
    [setRecent],
  );
  const addAlias = useCallback((from, to) => {
    aliases.current[from] = to;
  }, []);
  const notice = useCallback((n) => noticeRef.current?.(n), []);

  // What the action hooks share. Everything in it keeps its identity.
  const shared = useMemo(
    () => ({ repo, postsRef, tagsRef, rulesRef, aliases, addAlias, setPosts, setTags, setRules, setRecent, patch, pushRecentTags, notice }),
    [addAlias, setPosts, setTags, setRules, setRecent, patch, pushRecentTags, notice],
  );

  const reread = useRef(null);
  const originals = useOriginals(shared, reread);
  const { keep: keepOriginals, start: startOriginals } = originals;
  const reading = useReading(shared, fetcher, keepOriginals);
  const { runFetch, refresh } = reading;
  useEffect(() => {
    reread.current = refresh;
  }, [refresh]);
  const postActions = usePostActions(shared, keepOriginals);
  const tagActions = useTagActions(shared);
  const backup = useBackupActions(shared, { ready, posts, runFetch, refreshMax: BACKGROUND_REFRESH_MAX });

  // Loads everything and resumes fetches that didn't finish last time.
  useEffect(() => {
    let alive = true;
    const open = async () => {
      const r = await openRepo();
      await r.init();
      const loadLists = async () => {
        const [p, t, rl] = await Promise.all([r.listPosts(), r.listTags(), r.listRules()]);
        const rec = await readRecent(r, t);
        if (!alive) return null;
        setPosts(() => p);
        setTags(() => t);
        setRules(() => rl);
        setRecent(() => rec);
        return p;
      };
      // Every later write goes through the guard: if SQLite refuses one, the screen
      // (already updated optimistically) is reloaded from the database instead of
      // silently disagreeing with it until the next launch.
      let resyncing = false;
      repo.current = guardRepo(r, async (error, method) => {
        logError(`寫入失敗：${method}`, error);
        if (resyncing || !alive) return;
        resyncing = true;
        try {
          await loadLists();
        } catch (reloadError) {
          logError('寫入失敗後重新載入也失敗', reloadError);
        } finally {
          resyncing = false;
          notice({ kind: 'saveFailed' });
        }
      });
      // The theme first, before seeding and migration, so the first screen is drawn in it.
      // 相片 became the default in 2026-12: a phone still on the old default (雜誌)
      // moves to it once; choosing 雜誌 again afterwards sticks, and 底片 is kept.
      let th = normalizeThemeId(await r.getMeta('theme'));
      if (!(await r.getMeta('prints_default'))) {
        if (th === 'editorial') {
          th = DEFAULT_THEME;
          await r.setMeta('theme', th);
        }
        await r.setMeta('prints_default', '1');
      }
      if (alive) setThemeState(th);
      await seed(r);
      // 小標籤 that an old merge left where no screen shows them.
      for (const { id, parentId, color } of misplacedTags(await r.listTags())) await r.updateTag(id, { parentId, color });
      const dl = (await r.getMeta('download_too')) === '1';
      const qs = (await r.getMeta('quick_save')) !== '0';
      const keep = (await r.getMeta('keep_originals')) === '1';
      const loaded = await loadLists();
      if (!loaded) return;
      setDownloadTooState(dl);
      setQuickSaveState(qs);
      setReady(true);
      const resume = loaded.filter(needsRefresh);
      const loading = resume.filter((x) => x.status === 'loading');
      const stale = resume.filter((x) => x.status !== 'loading').slice(0, BACKGROUND_REFRESH_MAX);
      [...loading, ...stale].forEach((x) => runFetch(x.id, { resumed: true }));
      startOriginals(keep);
    };
    open().catch((error) => {
      logError('無法開啟收藏', error);
      if (alive) setLoadError(error);
    });
    return () => {
      alive = false;
    };
    // The actions are stable; this runs once, and again only for 再試一次.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const reload = useCallback(() => {
    setLoadError(null);
    setAttempt((n) => n + 1);
  }, []);

  const setDownloadToo = useCallback(async (value) => {
    setDownloadTooState(value);
    await repo.current?.setMeta('download_too', value ? '1' : '0');
  }, []);

  const setQuickSave = useCallback(async (value) => {
    setQuickSaveState(value);
    await repo.current?.setMeta('quick_save', value ? '1' : '0');
  }, []);

  const setTheme = useCallback(async (id) => {
    const value = normalizeThemeId(id);
    setThemeState(value);
    await repo.current?.setMeta('theme', value);
  }, []);

  const resolveId = useCallback((id) => aliases.current[id] || id, []);

  const { autoBackup, exportBackup, importBackup } = backup;
  const { webView: fetcherView, speed: fetchSpeed, noteLogout } = fetcher;
  const { ruleHits, addFromUrl, retry, retryAllFailed, retryLoginFailures, readPost } = reading;
  const { setPostTags, setFeatured, toggleFeatured, setFeaturedMany, markDownloaded, removeMany, remove, undoRemove, setTagsMany, setNote } = postActions;
  const { createTag, renameTag, recolorTag, setTagIcon, deleteTag, mergeTag, createRule, updateRule, deleteRule, applyRule, unapplyRule } = tagActions;
  const { on: keepsOriginals, setOn: setKeepOriginals, clear: clearOriginals, size: originalsSize } = originals;
  const value = useMemo(
    () => ({
      ready, loadError, reload,
      posts, tags, recent, rules, ruleHits, downloadToo, quickSave,
      fetcherView, fetchSpeed, noteLogout,
      addFromUrl, resolveId, retry, refresh, retryLoginFailures, retryAllFailed, readPost,
      setPostTags, toggleFeatured, setFeatured, markDownloaded, remove, removeMany, undoRemove, setTagsMany, setFeaturedMany, setNote,
      createTag, renameTag, recolorTag, setTagIcon, deleteTag, mergeTag, createRule, updateRule, deleteRule, applyRule, unapplyRule,
      setDownloadToo, setQuickSave,
      exportBackup, importBackup, autoBackup,
      keepsOriginals, setKeepOriginals, clearOriginals, originalsSize,
    }),
    [ready, loadError, reload, posts, tags, recent, rules, ruleHits, downloadToo, quickSave, fetcherView, fetchSpeed, noteLogout,
      addFromUrl, resolveId, retry, refresh, retryLoginFailures, retryAllFailed, readPost,
      setPostTags, toggleFeatured, setFeatured, markDownloaded, remove, removeMany, undoRemove, setTagsMany, setFeaturedMany, setNote,
      createTag, renameTag, recolorTag, setTagIcon, deleteTag, mergeTag, createRule, updateRule, deleteRule, applyRule, unapplyRule,
      setDownloadToo, setQuickSave, exportBackup, importBackup, autoBackup,
      keepsOriginals, setKeepOriginals, clearOriginals, originalsSize],
  );

  return (
    <CollectionContext.Provider value={value}>
      <ThemeProvider id={theme} onChange={setTheme}>
        {children}
      </ThemeProvider>
    </CollectionContext.Provider>
  );
}

export function useCollection() {
  const ctx = useContext(CollectionContext);
  if (!ctx) throw new Error('useCollection must be used inside CollectionProvider');
  return ctx;
}
