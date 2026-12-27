import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupFileName, backupReadAt, makeBackup, parseBackup, planImport } from '../src/collection/backup.js';

let n = 0;
const newId = (prefix) => `${prefix}${++n}`;

const tags = [
  { id: 'a', name: '追星', parentId: null, color: 'rose', createdAt: 1 },
  { id: 'b', name: '某團', parentId: 'a', color: 'rose', createdAt: 2 },
];
const posts = [
  { id: 'p1', code: 'C1', url: 'https://www.threads.com/@x/post/C1', author: 'x', caption: 'hi', media: [{ type: 'image', url: 'https://cdn/m.jpg', poster: 'https://cdn/m.jpg', ratio: 1 }], cover: 'file:///c.jpg', featured: true, downloaded: false, savedAt: 5, tagIds: ['b'] },
  { id: 'p2', code: null, url: 'https://www.threads.com/share/S2/', status: 'loading', media: [], tagIds: [] },
];

test('makeBackup drops local cover paths and unfinished placeholders', () => {
  const b = makeBackup(posts, tags, [], 9);
  assert.equal(b.exportedAt, 9);
  assert.equal(b.posts.length, 1);
  assert.equal('cover' in b.posts[0], false);
  assert.deepEqual(b.posts[0].tagIds, ['b']);
});

test('a tag object picked by the user is backed up and restored; an unknown one is dropped', () => {
  const b = parseBackup(JSON.stringify(makeBackup([], [{ ...tags[0], icon: 'pet' }, { id: 'c', name: '別的', parentId: null, color: 'sky', createdAt: 3 }])));
  assert.equal(b.tags[0].icon, 'pet');
  assert.equal('icon' in b.tags[1], false);
  const plan = planImport({ ...b, tags: [b.tags[0], { ...b.tags[1], icon: '../x' }] }, { tags: [], posts: [] }, newId);
  assert.deepEqual(plan.tagsToCreate.map((t) => t.icon), ['pet', undefined]);
});

test('parseBackup round-trips and rejects other files with a readable message', () => {
  const text = JSON.stringify(makeBackup(posts, tags));
  assert.equal(parseBackup(text).posts.length, 1);
  assert.throws(() => parseBackup('nope'), /不是收藏備份檔/);
  assert.throws(() => parseBackup('{"app":"other"}'), /不是 Threads 收藏/);
  assert.throws(() => parseBackup(JSON.stringify({ ...makeBackup([], []), version: 99 })), /較新的版本/);
});

test('planImport reuses tags by name, creates missing ones, and skips saved posts', () => {
  const backup = makeBackup(posts, tags);
  // The target phone already has 追星 (different id) and post C1? No — only 追星.
  const existing = { tags: [{ id: 'X', name: '追星', parentId: null, color: 'sky' }], posts: [] };
  const plan = planImport(backup, existing, newId);
  assert.equal(plan.tagsToCreate.length, 1); // only 某團, under the existing 追星
  assert.equal(plan.tagsToCreate[0].parentId, 'X');
  assert.equal(plan.postsToInsert.length, 1);
  assert.deepEqual(plan.postsToInsert[0].tagIds, [plan.tagsToCreate[0].id]);
  assert.equal(plan.postsToInsert[0].fetchedAt, null);

  const again = planImport(backup, { tags: [...existing.tags, plan.tagsToCreate[0]], posts: plan.postsToInsert }, newId);
  assert.equal(again.tagsToCreate.length, 0);
  assert.equal(again.postsToInsert.length, 0);
  assert.equal(again.skipped, 1);
});

test('backupFileName is dated', () => {
  assert.equal(backupFileName(new Date(2026, 9, 30).getTime()), 'threads-collection-20261030.json');
});

test('version 2 carries notes and rules; planImport maps rules to the new tag ids and skips known ones', () => {
  const withNote = [{ ...posts[0], note: '為什麼收藏：燈光' }, { ...posts[0], id: 'p3', code: 'C3', note: '' }];
  const rules = [
    { id: 'r1', kind: 'author', value: 'x', tagId: 'b', createdAt: 3 },
    { id: 'r2', kind: 'keyword', value: '巡演', tagId: 'a', createdAt: 4 },
    { id: 'r3', kind: 'keyword', value: '舊', tagId: 'gone', createdAt: 5 },
  ];
  const b = makeBackup(withNote, tags, rules, 9);
  assert.equal(b.version, 2);
  assert.equal(b.posts[0].note, '為什麼收藏：燈光');
  assert.equal('note' in b.posts[1], false, 'no empty notes in the file');
  assert.deepEqual(b.rules[0], { kind: 'author', value: 'x', tagId: 'b', createdAt: 3 });

  const existing = {
    tags: [{ id: 'X', name: '追星', parentId: null, color: 'sky' }],
    posts: [],
    rules: [{ id: 'mine', kind: 'keyword', value: '巡演', tagId: 'X', createdAt: 1 }],
  };
  const plan = planImport(parseBackup(JSON.stringify(b)), existing, newId);
  const child = plan.tagsToCreate[0].id;
  assert.equal(plan.postsToInsert[0].note, '為什麼收藏：燈光');
  assert.equal(plan.postsToInsert[1].note, '');
  assert.deepEqual(plan.rulesToCreate.map((r) => [r.kind, r.value, r.tagId]), [['author', 'x', child]]);
  assert.match(plan.rulesToCreate[0].id, /^r/);
});

test('an existing post without a note gets the note from the backup; one with a note keeps it', () => {
  const b = makeBackup([{ ...posts[0], note: '備份裡的筆記' }], tags, []);
  const plan = planImport(b, { tags, posts: [{ id: 'mine', code: 'C1', note: '' }] }, newId);
  assert.equal(plan.skipped, 1);
  assert.deepEqual(plan.notesToFill, [{ id: 'mine', note: '備份裡的筆記' }]);
  const kept = planImport(b, { tags, posts: [{ id: 'mine', code: 'C1', note: '我的' }] }, newId);
  assert.deepEqual(kept.notesToFill, []);
});

test('version 1 backups (no notes, no rules) still import', () => {
  const v1 = {
    app: 'threads-downloader',
    version: 1,
    exportedAt: 1,
    tags: [{ id: 'a', name: '追星', parentId: null, color: 'rose', createdAt: 1 }],
    posts: [{ code: 'OLD', url: 'https://www.threads.com/@x/post/OLD', author: 'x', caption: 'hi', media: [], featured: false, downloaded: true, savedAt: 2, tagIds: ['a'] }],
  };
  const plan = planImport(parseBackup(JSON.stringify(v1)), { tags: [], posts: [] }, newId);
  assert.equal(plan.postsToInsert.length, 1);
  assert.equal(plan.postsToInsert[0].note, '');
  assert.deepEqual(plan.rulesToCreate, []);
  assert.deepEqual(plan.notesToFill, []);
});

test('a damaged backup imports what is good instead of failing', () => {
  const text = JSON.stringify({
    app: 'threads-downloader',
    version: 2,
    tags: [null, { id: 1, name: 'x' }, { id: 't', name: '  ' }, { id: 'a', name: '生活', color: 'nope', createdAt: 'x' }],
    posts: [null, 'x', { code: 'C9', url: 'https://www.threads.com/@x/post/C9', tagIds: 'a', savedAt: 'yesterday', media: {} }],
    rules: [null, { kind: 'author', value: 5, tagId: 'a' }],
  });
  const plan = planImport(parseBackup(text), { posts: [], tags: [] }, newId);
  assert.deepEqual(plan.tagsToCreate.map((t) => [t.name, t.color, typeof t.createdAt]), [['生活', 'slate', 'number']]);
  assert.equal(plan.postsToInsert.length, 1);
  assert.equal(typeof plan.postsToInsert[0].savedAt, 'number');
  assert.deepEqual(plan.postsToInsert[0].tagIds, []);
});

test('a backup made while 小標籤 were hidden brings them back', () => {
  const b = makeBackup([], [
    { id: 'l', name: '生活', parentId: null, color: 'green' },
    { id: 'h', name: '居家', parentId: 'l', color: 'green' },
    { id: 'k', name: '咖啡', parentId: 'h', color: 'orange' },
  ]);
  const plan = planImport(parseBackup(JSON.stringify(b)), { posts: [], tags: [] }, newId);
  const id = (name) => plan.tagsToCreate.find((t) => t.name === name);
  assert.equal(id('咖啡').parentId, id('生活').id);
});

test('backupReadAt never lies in the future', () => {
  assert.equal(backupReadAt({ exportedAt: 5 }, 100), 5);
  assert.equal(backupReadAt({ exportedAt: 500 }, 100), 100);
  assert.equal(backupReadAt({ exportedAt: 'x' }, 100), 100);
  assert.equal(backupReadAt({}, 100), 100);
});
