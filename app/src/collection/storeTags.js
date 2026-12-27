import { useCallback } from 'react';
import { newId, nextTagColor } from './collectionModel';
import { mergeTagTree } from './tagModel';
import { dropRules, normalizeRuleValue, postsToTag, repointRules } from './tagRules';

// 標籤管理 and 自動標籤規則. `s`: the store's shared state (store.js).
export function useTagActions(s) {
  const { repo, postsRef, tagsRef, rulesRef, setPosts, setTags, setRules, setRecent } = s;

  const createTag = useCallback(
    async (name, parentId) => {
      const parent = parentId && tagsRef.current.find((t) => t.id === parentId);
      const tag = {
        id: newId('t'),
        name: name.trim(),
        parentId: parentId || null,
        color: parent ? parent.color : nextTagColor(tagsRef.current),
        createdAt: Date.now(),
      };
      setTags((list) => [...list, tag]);
      await repo.current.insertTag(tag);
      return tag;
    },
    [repo, tagsRef, setTags],
  );

  const renameTag = useCallback(
    async (id, name) => {
      setTags((list) => list.map((t) => (t.id === id ? { ...t, name: name.trim() } : t)));
      await repo.current.updateTag(id, { name: name.trim() });
    },
    [repo, setTags],
  );

  const recolorTag = useCallback(
    async (id, color) => {
      setTags((list) => list.map((t) => (t.id === id || t.parentId === id ? { ...t, color } : t)));
      await repo.current.updateTag(id, { color });
    },
    [repo, setTags],
  );

  // The 3D object shown for a 大標籤.
  const setTagIcon = useCallback(
    async (id, icon) => {
      setTags((list) => list.map((t) => (t.id === id ? { ...t, icon } : t)));
      await repo.current.updateTag(id, { icon });
    },
    [repo, setTags],
  );

  const deleteTag = useCallback(
    async (id) => {
      const gone = new Set(tagsRef.current.filter((t) => t.id === id || t.parentId === id).map((t) => t.id));
      setTags((list) => list.filter((t) => !gone.has(t.id)));
      setPosts((list) => list.map((p) => ({ ...p, tagIds: p.tagIds.filter((x) => !gone.has(x)) })));
      setRecent((list) => list.filter((x) => !gone.has(x)));
      setRules((list) => dropRules(list, gone)); // the repo drops them by ON DELETE CASCADE
      await repo.current.deleteTag(id);
    },
    [repo, tagsRef, setPosts, setTags, setRules, setRecent],
  );

  const mergeTag = useCallback(
    async (fromId, toId) => {
      setPosts((list) =>
        list.map((p) =>
          p.tagIds.includes(fromId) ? { ...p, tagIds: [...new Set(p.tagIds.filter((x) => x !== fromId).concat(toId))] } : p,
        ),
      );
      setTags((list) => mergeTagTree(list, fromId, toId));
      setRecent((list) => list.filter((x) => x !== fromId));
      setRules((list) => repointRules(list, fromId, toId));
      await repo.current.mergeTag(fromId, toId);
    },
    [repo, setPosts, setTags, setRules, setRecent],
  );

  // createRule / updateRule take { kind, value, tagId } (validate with ruleError
  // first) and return the stored rule.
  const createRule = useCallback(
    async ({ kind, value, tagId }) => {
      const rule = { id: newId('r'), kind, value: normalizeRuleValue(kind, value), tagId, createdAt: Date.now() };
      setRules((list) => [...list, rule]);
      await repo.current.insertRule(rule);
      return rule;
    },
    [repo, setRules],
  );

  const updateRule = useCallback(
    async (id, { kind, value, tagId }) => {
      const fields = { kind, value: normalizeRuleValue(kind, value), tagId };
      setRules((list) => list.map((r) => (r.id === id ? { ...r, ...fields } : r)));
      await repo.current.updateRule(id, fields);
      return rulesRef.current.find((r) => r.id === id);
    },
    [repo, rulesRef, setRules],
  );

  const deleteRule = useCallback(
    async (id) => {
      setRules((list) => list.filter((r) => r.id !== id));
      await repo.current.deleteRule(id);
    },
    [repo, setRules],
  );

  // 套用到現有收藏: adds the rule's tag to every saved post it matches.
  // Returns the ids of the posts that changed (for 復原 → unapplyRule).
  const applyRule = useCallback(
    async (rule) => {
      const ids = postsToTag(rule, postsRef.current, tagsRef.current).map((p) => p.id);
      const changed = new Set(ids);
      setPosts((list) => list.map((p) => (changed.has(p.id) ? { ...p, tagIds: [...p.tagIds, rule.tagId] } : p)));
      for (const id of ids) {
        const p = postsRef.current.find((x) => x.id === id);
        if (p) await repo.current.setPostTags(id, p.tagIds);
      }
      return ids;
    },
    [repo, postsRef, tagsRef, setPosts],
  );

  const unapplyRule = useCallback(
    async (tagId, ids) => {
      const changed = new Set(ids);
      setPosts((list) => list.map((p) => (changed.has(p.id) ? { ...p, tagIds: p.tagIds.filter((x) => x !== tagId) } : p)));
      for (const id of ids) {
        const p = postsRef.current.find((x) => x.id === id);
        if (p) await repo.current.setPostTags(id, p.tagIds);
      }
    },
    [repo, postsRef, setPosts],
  );

  return { createTag, renameTag, recolorTag, setTagIcon, deleteTag, mergeTag, createRule, updateRule, deleteRule, applyRule, unapplyRule };
}
