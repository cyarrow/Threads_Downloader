import { useCallback } from 'react';
import { useAutoBackup } from './autoBackup';
import { backupReadAt, makeBackup, parseBackup, planImport } from './backup';
import { newId } from './collectionModel';
import { saveCover } from './covers';

// Covers downloaded at once after importing a backup.
const COVER_DOWNLOADS = 4;

// 匯出 / 匯入備份 and 自動備份 (autoBackup.js). `s`: the store's shared state
// (store.js). `refreshMax`: how many old cards may be read from Threads per launch.
export function useBackupActions(s, { ready, posts, runFetch, refreshMax }) {
  const { repo, postsRef, tagsRef, rulesRef, setPosts, setTags, setRules, patch } = s;
  const autoBackup = useAutoBackup({ repo, ready, posts, postsRef, tagsRef, rulesRef });
  const { noteManualExport } = autoBackup;

  const exportBackup = useCallback(() => {
    noteManualExport();
    return JSON.stringify(makeBackup(postsRef.current, tagsRef.current, rulesRef.current), null, 1);
  }, [noteManualExport, postsRef, tagsRef, rulesRef]);

  // Covers for imported posts. The backup's image links usually still work (a
  // backup made minutes ago for a reinstall; Threads' links last days), so each
  // cover is downloaded straight from its link, a few at a time, with no Threads
  // page to load. Such a post, and a text-only one, then counts as read as of the
  // backup's date. Only posts whose link has expired are read from Threads, the
  // first `refreshMax` now and the rest on later launches.
  const restoreCovers = useCallback(
    async (imported, readAt) => {
      const queue = [...imported];
      const expired = [];
      const worker = async () => {
        for (let p = queue.shift(); p; p = queue.shift()) {
          const poster = p.media[0]?.poster || (p.media[0]?.type === 'image' ? p.media[0].url : null);
          if (!p.media.length) await patch(p.id, { fetchedAt: readAt });
          else {
            const cover = poster ? await saveCover(p.code, poster) : null;
            if (cover) await patch(p.id, { cover, fetchedAt: readAt });
            else expired.push(p);
          }
        }
      };
      await Promise.all(Array.from({ length: COVER_DOWNLOADS }, worker));
      expired.slice(0, refreshMax).forEach((p) => runFetch(p.id));
    },
    [patch, runFetch, refreshMax],
  );

  // Returns { added, skipped }; throws with a readable message for bad files.
  const importBackup = useCallback(
    async (text) => {
      const backup = parseBackup(text);
      const plan = planImport(backup, { posts: postsRef.current, tags: tagsRef.current, rules: rulesRef.current }, newId);
      for (const tag of plan.tagsToCreate) await repo.current.insertTag(tag);
      for (const post of plan.postsToInsert) await repo.current.insertPost(post);
      for (const rule of plan.rulesToCreate) await repo.current.insertRule(rule);
      for (const { id, note } of plan.notesToFill) await repo.current.updatePost(id, { note });
      const filled = Object.fromEntries(plan.notesToFill.map((n) => [n.id, n.note]));
      setTags((list) => [...list, ...plan.tagsToCreate]);
      setRules((list) => [...list, ...plan.rulesToCreate]);
      setPosts((list) =>
        [...list.map((p) => (filled[p.id] ? { ...p, note: filled[p.id] } : p)), ...plan.postsToInsert].sort((a, b) => b.savedAt - a.savedAt),
      );
      // Bring covers back in the background (not awaited: the import is done).
      restoreCovers(plan.postsToInsert, backupReadAt(backup));
      return { added: plan.postsToInsert.length, skipped: plan.skipped };
    },
    [repo, postsRef, tagsRef, rulesRef, restoreCovers, setPosts, setTags, setRules],
  );

  return { autoBackup, exportBackup, importBackup };
}
