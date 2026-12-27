// Storage for the collection. Two implementations share one interface:
// - createSqlRepo(db): SQLite through an async driver (expo-sqlite on device,
//   node:sqlite in tests) exposing execAsync / runAsync / getAllAsync /
//   getFirstAsync / withTransactionAsync.
// - createMemoryRepo(): in-memory, for the web build used in E2E tests.
//
// Post: { id, code, url, author, caption, media: [{ type, url, poster, ratio }],
//         cover, status: 'loading' | 'ready' | 'failed' | 'sourceDeleted',
//         error, featured, downloaded, savedAt, fetchedAt, note, tagIds: [] }
//         note: the user's own words (''  = none; NULL in SQLite), see noteModel.js
//         originals: file:// copies of `media`, same order, null where missing
//         ([] = none kept), see originalsModel.js
// Tag:  { id, name, parentId, color, icon, createdAt }
// Rule: { id, kind: 'author' | 'keyword', value, tagId, createdAt } (自動標籤規則, tagRules.js)

import { mergeTagTree } from './tagModel.js';

// 1: posts, tags, post_tags, meta. 2: posts.note + tag_rules. 3: posts.originals. 4: tags.icon.
export const SCHEMA_VERSION = 4;

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY NOT NULL,
  code TEXT UNIQUE,
  url TEXT NOT NULL,
  author TEXT,
  caption TEXT,
  media TEXT NOT NULL DEFAULT '[]',
  cover TEXT,
  status TEXT NOT NULL DEFAULT 'loading',
  error TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  downloaded INTEGER NOT NULL DEFAULT 0,
  saved_at INTEGER NOT NULL,
  fetched_at INTEGER,
  note TEXT,
  originals TEXT
);
CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES tags(id) ON DELETE CASCADE,
  color TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  icon TEXT
);
CREATE TABLE IF NOT EXISTS post_tags (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT);
CREATE INDEX IF NOT EXISTS posts_saved_at ON posts (saved_at DESC);
CREATE TABLE IF NOT EXISTS tag_rules (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  UNIQUE (kind, value, tag_id)
);
`;

// Columns added after a table first shipped. CREATE TABLE IF NOT EXISTS leaves an
// existing table as it was, so init() adds any of these that are missing.
const ADDED_COLUMNS = [
  { table: 'posts', column: 'note', type: 'TEXT' },
  { table: 'posts', column: 'originals', type: 'TEXT' },
  { table: 'tags', column: 'icon', type: 'TEXT' },
];

const POST_COLUMNS = {
  code: 'code',
  url: 'url',
  author: 'author',
  caption: 'caption',
  media: 'media',
  cover: 'cover',
  status: 'status',
  error: 'error',
  featured: 'featured',
  downloaded: 'downloaded',
  savedAt: 'saved_at',
  fetchedAt: 'fetched_at',
  note: 'note',
  originals: 'originals',
};

function toColumn(key, value) {
  if (key === 'media') return JSON.stringify(value || []);
  if (key === 'featured' || key === 'downloaded') return value ? 1 : 0;
  if (key === 'note') return value ? String(value) : null;
  if (key === 'originals') return value?.length ? JSON.stringify(value) : null;
  return value === undefined ? null : value;
}

function rowToPost(row, tagIds) {
  return {
    id: row.id,
    code: row.code,
    url: row.url,
    author: row.author || '',
    caption: row.caption || '',
    media: JSON.parse(row.media || '[]'),
    cover: row.cover,
    status: row.status,
    error: row.error,
    featured: !!row.featured,
    downloaded: !!row.downloaded,
    savedAt: row.saved_at,
    fetchedAt: row.fetched_at,
    note: row.note || '',
    originals: JSON.parse(row.originals || '[]'),
    tagIds: tagIds || [],
  };
}

const rowToTag = (row) => ({
  id: row.id,
  name: row.name,
  parentId: row.parent_id,
  color: row.color,
  icon: row.icon || null,
  createdAt: row.created_at,
});

const rowToRule = (row) => ({ id: row.id, kind: row.kind, value: row.value, tagId: row.tag_id, createdAt: row.created_at });

// Runs the wrapped calls one after another. expo-sqlite's withTransactionAsync
// is not exclusive: two transactions started together fail with "cannot start a
// transaction within a transaction", and the loser's ROLLBACK undoes the other
// one's work too (e.g. tapping 完成 just as a post finishes loading).
function serializer() {
  let tail = Promise.resolve();
  return (fn) => {
    const run = tail.then(() => fn());
    tail = run.catch(() => {});
    return run;
  };
}

export function createSqlRepo(db) {
  return serializeWrites(createRawSqlRepo(db));
}

const SQL_WRITES = ['insertPost', 'updatePost', 'deletePost', 'setPostTags', 'insertTag', 'updateTag', 'deleteTag', 'mergeTag', 'insertRule', 'updateRule', 'deleteRule', 'setMeta'];

function serializeWrites(repo) {
  const serial = serializer();
  const out = { ...repo };
  for (const name of SQL_WRITES) out[name] = (...args) => serial(() => repo[name](...args));
  return out;
}

function createRawSqlRepo(db) {
  const insertPost = async (post) => {
    const keys = Object.keys(POST_COLUMNS).filter((k) => post[k] !== undefined);
    await db.runAsync(
      `INSERT INTO posts (id, ${keys.map((k) => POST_COLUMNS[k]).join(', ')}) VALUES (?${', ?'.repeat(keys.length)})`,
      [post.id, ...keys.map((k) => toColumn(k, post[k]))],
    );
    for (const tagId of post.tagIds || []) {
      await db.runAsync('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)', [post.id, tagId]);
    }
  };

  return {
    async init() {
      await db.execAsync(SCHEMA);
      for (const { table, column, type } of ADDED_COLUMNS) {
        const cols = await db.getAllAsync(`PRAGMA table_info(${table})`);
        if (!cols.some((c) => c.name === column)) await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
      }
      await db.runAsync(
        'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        ['schema_version', String(SCHEMA_VERSION)],
      );
    },

    async listPosts() {
      const rows = await db.getAllAsync('SELECT * FROM posts ORDER BY saved_at DESC');
      const links = await db.getAllAsync('SELECT post_id, tag_id FROM post_tags');
      const byPost = {};
      for (const l of links) (byPost[l.post_id] ||= []).push(l.tag_id);
      return rows.map((r) => rowToPost(r, byPost[r.id]));
    },

    async listTags() {
      const rows = await db.getAllAsync('SELECT * FROM tags ORDER BY created_at ASC');
      return rows.map(rowToTag);
    },

    async findByCode(code) {
      const row = await db.getFirstAsync('SELECT * FROM posts WHERE code = ?', [code]);
      if (!row) return null;
      const links = await db.getAllAsync('SELECT tag_id FROM post_tags WHERE post_id = ?', [row.id]);
      return rowToPost(row, links.map((l) => l.tag_id));
    },

    insertPost: (post) => db.withTransactionAsync(() => insertPost(post)),

    async updatePost(id, patch) {
      const keys = Object.keys(patch).filter((k) => POST_COLUMNS[k]);
      if (!keys.length) return;
      await db.runAsync(
        `UPDATE posts SET ${keys.map((k) => `${POST_COLUMNS[k]} = ?`).join(', ')} WHERE id = ?`,
        [...keys.map((k) => toColumn(k, patch[k])), id],
      );
    },

    deletePost: (id) => db.runAsync('DELETE FROM posts WHERE id = ?', [id]),

    setPostTags: (postId, tagIds) =>
      db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM post_tags WHERE post_id = ?', [postId]);
        for (const tagId of tagIds) {
          await db.runAsync('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)', [postId, tagId]);
        }
      }),

    insertTag: (tag) =>
      db.runAsync('INSERT INTO tags (id, name, parent_id, color, created_at, icon) VALUES (?, ?, ?, ?, ?, ?)', [
        tag.id,
        tag.name,
        tag.parentId || null,
        tag.color,
        tag.createdAt,
        tag.icon || null,
      ]),

    async updateTag(id, patch) {
      const cols = { name: 'name', color: 'color', parentId: 'parent_id', icon: 'icon' };
      const keys = Object.keys(patch).filter((k) => cols[k]);
      if (!keys.length) return;
      await db.runAsync(`UPDATE tags SET ${keys.map((k) => `${cols[k]} = ?`).join(', ')} WHERE id = ?`, [
        ...keys.map((k) => patch[k]),
        id,
      ]);
      // Children always share their parent's color.
      if (patch.color) await db.runAsync('UPDATE tags SET color = ? WHERE parent_id = ?', [patch.color, id]);
    },

    // Deletes a tag (and, for a parent, its children); posts just lose those tags.
    deleteTag: (id) => db.runAsync('DELETE FROM tags WHERE id = ? OR parent_id = ?', [id, id]),

    // Moves every post tagged `fromId` to `toId`, then deletes `fromId`. Rules
    // follow the tag; one that would duplicate a rule `toId` already has goes
    // away with `fromId` (ON DELETE CASCADE).
    mergeTag: (fromId, toId) =>
      db.withTransactionAsync(async () => {
        await db.runAsync('INSERT OR IGNORE INTO post_tags (post_id, tag_id) SELECT post_id, ? FROM post_tags WHERE tag_id = ?', [toId, fromId]);
        await db.runAsync('UPDATE OR IGNORE tag_rules SET tag_id = ? WHERE tag_id = ?', [toId, fromId]);
        // Same rules as tagModel.mergeTagTree: 小標籤 of `fromId` stay 小標籤.
        const to = await db.getFirstAsync('SELECT parent_id FROM tags WHERE id = ?', [toId]);
        const home = to?.parent_id && to.parent_id !== fromId ? to.parent_id : toId;
        if (to?.parent_id === fromId) await db.runAsync('UPDATE tags SET parent_id = NULL WHERE id = ?', [toId]);
        await db.runAsync('UPDATE tags SET color = (SELECT color FROM tags WHERE id = ?), parent_id = ? WHERE parent_id = ?', [home, home, fromId]);
        await db.runAsync('DELETE FROM tags WHERE id = ?', [fromId]);
      }),

    // --- 自動標籤規則 ---
    async listRules() {
      const rows = await db.getAllAsync('SELECT * FROM tag_rules ORDER BY created_at ASC');
      return rows.map(rowToRule);
    },

    insertRule: (rule) =>
      db.runAsync('INSERT INTO tag_rules (id, kind, value, tag_id, created_at) VALUES (?, ?, ?, ?, ?)', [
        rule.id,
        rule.kind,
        rule.value,
        rule.tagId,
        rule.createdAt,
      ]),

    async updateRule(id, patch) {
      const cols = { kind: 'kind', value: 'value', tagId: 'tag_id' };
      const keys = Object.keys(patch).filter((k) => cols[k]);
      if (!keys.length) return;
      await db.runAsync(`UPDATE tag_rules SET ${keys.map((k) => `${cols[k]} = ?`).join(', ')} WHERE id = ?`, [
        ...keys.map((k) => patch[k]),
        id,
      ]);
    },

    deleteRule: (id) => db.runAsync('DELETE FROM tag_rules WHERE id = ?', [id]),

    async getMeta(key) {
      const row = await db.getFirstAsync('SELECT value FROM meta WHERE key = ?', [key]);
      return row ? row.value : null;
    },

    setMeta: (key, value) =>
      db.runAsync('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [
        key,
        value,
      ]),
  };
}

export function createMemoryRepo() {
  let posts = [];
  let tags = [];
  let rules = [];
  const meta = {};
  const clone = (p) => ({ ...p, note: p.note || '', originals: [...(p.originals || [])], media: [...(p.media || [])], tagIds: [...(p.tagIds || [])] });
  const sameRule = (a, b) => a.kind === b.kind && a.value === b.value && a.tagId === b.tagId;

  return {
    async init() {},
    listPosts: async () => [...posts].sort((a, b) => b.savedAt - a.savedAt).map(clone),
    listTags: async () => [...tags].sort((a, b) => a.createdAt - b.createdAt).map((t) => ({ ...t })),
    findByCode: async (code) => {
      const p = posts.find((x) => x.code === code);
      return p ? clone(p) : null;
    },
    async insertPost(post) {
      if (posts.some((p) => p.id === post.id || (post.code && p.code === post.code))) {
        throw new Error('UNIQUE constraint failed');
      }
      posts.push(clone({ featured: false, downloaded: false, status: 'loading', media: [], tagIds: [], ...post }));
    },
    async updatePost(id, patch) {
      const known = Object.keys(patch).filter((k) => POST_COLUMNS[k]);
      posts = posts.map((p) => (p.id === id ? { ...p, ...Object.fromEntries(known.map((k) => [k, patch[k]])) } : p));
    },
    async deletePost(id) {
      posts = posts.filter((p) => p.id !== id);
    },
    async setPostTags(postId, tagIds) {
      posts = posts.map((p) => (p.id === postId ? { ...p, tagIds: [...new Set(tagIds)] } : p));
    },
    async insertTag(tag) {
      tags.push({ ...tag, parentId: tag.parentId || null, icon: tag.icon || null });
    },
    async updateTag(id, patch) {
      const known = Object.keys(patch).filter((k) => ['name', 'color', 'parentId', 'icon'].includes(k));
      tags = tags.map((t) => (t.id === id ? { ...t, ...Object.fromEntries(known.map((k) => [k, patch[k]])) } : t));
      if (patch.color) tags = tags.map((t) => (t.parentId === id ? { ...t, color: patch.color } : t));
    },
    async deleteTag(id) {
      const gone = new Set(tags.filter((t) => t.id === id || t.parentId === id).map((t) => t.id));
      tags = tags.filter((t) => !gone.has(t.id));
      posts = posts.map((p) => ({ ...p, tagIds: p.tagIds.filter((x) => !gone.has(x)) }));
      rules = rules.filter((r) => !gone.has(r.tagId));
    },
    async mergeTag(fromId, toId) {
      posts = posts.map((p) =>
        p.tagIds.includes(fromId) ? { ...p, tagIds: [...new Set(p.tagIds.filter((x) => x !== fromId).concat(toId))] } : p,
      );
      tags = mergeTagTree(tags, fromId, toId);
      rules = rules
        .map((r) => (r.tagId === fromId && !rules.some((o) => sameRule(o, { ...r, tagId: toId })) ? { ...r, tagId: toId } : r))
        .filter((r) => r.tagId !== fromId);
    },
    listRules: async () => [...rules].sort((a, b) => a.createdAt - b.createdAt).map((r) => ({ ...r })),
    async insertRule(rule) {
      if (rules.some((r) => r.id === rule.id || sameRule(r, rule))) throw new Error('UNIQUE constraint failed');
      if (!tags.some((t) => t.id === rule.tagId)) throw new Error('FOREIGN KEY constraint failed');
      rules.push({ id: rule.id, kind: rule.kind, value: rule.value, tagId: rule.tagId, createdAt: rule.createdAt });
    },
    async updateRule(id, patch) {
      const known = Object.keys(patch).filter((k) => ['kind', 'value', 'tagId'].includes(k));
      rules = rules.map((r) => (r.id === id ? { ...r, ...Object.fromEntries(known.map((k) => [k, patch[k]])) } : r));
    },
    async deleteRule(id) {
      rules = rules.filter((r) => r.id !== id);
    },
    getMeta: async (key) => (key in meta ? meta[key] : null),
    async setMeta(key, value) {
      meta[key] = value;
    },
  };
}
