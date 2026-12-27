// Pure helpers for two-level tags. Tags: { id, name, parentId|null, color }.
// Posts store any tag ids (parent or child); a parent filter also matches its children.

export const UNCATEGORIZED = '__none__';

export function indexTags(tags) {
  const byId = Object.fromEntries(tags.map((t) => [t.id, t]));
  const parents = tags.filter((t) => !t.parentId);
  const children = {};
  for (const t of tags) if (t.parentId) (children[t.parentId] ||= []).push(t);
  return { byId, parents, children };
}

// The tag list after merging `fromId` into `toId`. Tags are two levels deep, so
// when a 大標籤 goes into a 小標籤 its own 小標籤 move beside that one (under the
// same 大標籤), not below it, where no screen or filter would show them.
export function mergeTagTree(tags, fromId, toId) {
  const to = tags.find((t) => t.id === toId);
  if (!to || fromId === toId) return tags;
  // Merged into its own 小標籤: that one takes its place as a 大標籤.
  const home = to.parentId && to.parentId !== fromId ? tags.find((t) => t.id === to.parentId) || to : to;
  return tags
    .filter((t) => t.id !== fromId)
    .map((t) => {
      if (t.id === toId) return to.parentId === fromId ? { ...t, parentId: null } : t;
      return t.parentId === fromId ? { ...t, parentId: home.id, color: home.color } : t;
    });
}

// Tags that ended up below a 小標籤 (merges before build 58, or a backup of such
// a collection) are in no screen. Returns [{ id, parentId, color }]: where each
// belongs, under the 大標籤 at the top of its chain.
export function misplacedTags(tags) {
  const byId = Object.fromEntries(tags.map((t) => [t.id, t]));
  const out = [];
  for (const t of tags) {
    let top = t;
    const seen = new Set([t.id]);
    while (top.parentId && byId[top.parentId] && !seen.has(top.parentId)) {
      top = byId[top.parentId];
      seen.add(top.id);
    }
    if (t.parentId && t.parentId !== top.id && top !== t) out.push({ id: t.id, parentId: top.id, color: top.color });
  }
  return out;
}

// "追星 › 星光少年團" for a child, "追星" for a parent.
export function tagLabel(tag, byId) {
  const parent = tag.parentId && byId[tag.parentId];
  return parent ? `${parent.name} › ${tag.name}` : tag.name;
}

// Selected filter ids → set of tag ids a post may carry to match (parents expand).
function expand(selected, index) {
  const ids = new Set();
  for (const id of selected) {
    ids.add(id);
    for (const child of index.children[id] || []) ids.add(child.id);
  }
  return ids;
}

// Union across selected tags; UNCATEGORIZED matches posts without tags.
// `query` matches author, caption, the user's note or a tag name, case-insensitively.
export function filterPosts(posts, selected, query, index) {
  const ids = expand(selected, index);
  const q = query.trim().toLowerCase();
  return posts.filter((p) => {
    if (selected.length) {
      const tagged = p.tagIds.some((id) => ids.has(id));
      const none = selected.includes(UNCATEGORIZED) && p.tagIds.length === 0;
      if (!tagged && !none) return false;
    }
    if (!q) return true;
    return (
      p.author.toLowerCase().includes(q) ||
      (p.caption || '').toLowerCase().includes(q) ||
      (p.note || '').toLowerCase().includes(q) ||
      p.tagIds.some((id) => index.byId[id]?.name.toLowerCase().includes(q))
    );
  });
}

// Hue a post's tag chip should use (children inherit the parent's color).
export function tagHue(tag, byId) {
  return (tag.parentId && byId[tag.parentId]?.color) || tag.color || 'slate';
}

// Shows the first `max` chips and folds the rest into a "+N" disclosure,
// keeping every selected chip visible.
export function foldChips(items, selected, max, expanded) {
  if (expanded || items.length <= max) return { visible: items, hidden: 0 };
  const head = items.slice(0, max);
  const pinned = items.slice(max).filter((t) => selected.includes(t.id));
  return { visible: [...head, ...pinned], hidden: items.length - max - pinned.length };
}

// 所有標籤 covers: one entry per 大標籤, in tag order. `count` includes posts
// tagged with any of its 小標籤; `cover` is the newest post with a picture and
// `latest` the newest post at all (a text-only family shows its words instead).
// Loading / failed cards are left out: they have nothing to show yet.
export function tagSummaries(posts, index) {
  const ready = posts.filter((p) => p.status !== 'loading' && p.status !== 'failed');
  return index.parents.map((tag) => {
    const kids = index.children[tag.id] || [];
    const family = new Set([tag.id, ...kids.map((k) => k.id)]);
    const own = ready.filter((p) => p.tagIds.some((id) => family.has(id))).sort((a, b) => b.savedAt - a.savedAt);
    return {
      tag,
      count: own.length,
      cover: own.find((p) => p.media.length > 0 || !!p.cover) || null,
      latest: own[0] || null,
      kids,
    };
  });
}

// Readable posts with no tag (the 未分類 pile the deck sorts).
export function untaggedCount(posts) {
  return posts.filter((p) => !p.tagIds.length && p.status === 'ready').length;
}
