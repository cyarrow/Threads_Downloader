import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DEFAULT_TAGS } from '../src/collection/collectionModel.js';
import { TAG_ICONS, isTagIcon, tagIcon } from '../src/collection/tagIcons.js';

test('the five starting tags get their own objects', () => {
  assert.deepEqual(DEFAULT_TAGS.map((t) => tagIcon(t)), ['star', 'life', 'food', 'trip', 'meme']);
});

test('the picked object wins, then the name, then the paper tag', () => {
  assert.equal(tagIcon({ name: '美食', icon: 'pet' }), 'pet');
  assert.equal(tagIcon({ name: '美食', icon: 'gone' }), 'food');
  assert.equal(tagIcon({ name: '貓貓', icon: null }), 'pet');
  assert.equal(tagIcon({ name: '稍後再看' }), 'tag');
  assert.equal(tagIcon(undefined), 'tag');
});

test('latin words only match whole words', () => {
  assert.equal(tagIcon({ name: 'AI 工具' }), 'work');
  assert.equal(tagIcon({ name: 'Taipei' }), 'tag');
});

test('every object has an image in the app, wired up in TagObject.js', () => {
  const src = readFileSync(new URL('../src/collection/ui/TagObject.js', import.meta.url), 'utf8');
  for (const { id } of [...TAG_ICONS, { id: 'box' }]) {
    assert.ok(existsSync(new URL(`../assets/art/obj-${id}.webp`, import.meta.url)), id);
    assert.ok(src.includes(`obj-${id}.webp`), id);
  }
  assert.ok(isTagIcon('star') && !isTagIcon('box') && !isTagIcon(null));
});
