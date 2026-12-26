import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canDownload, missingOriginals, sizeLabel, wantsOriginals, withOriginals } from '../src/collection/originalsModel.js';

const media = [
  { type: 'image', url: 'https://c/1.jpg', poster: 'https://c/1.jpg' },
  { type: 'video', url: 'https://c/2.mp4', poster: 'https://c/2.jpg' },
];
const post = (over) => ({ code: 'A', status: 'ready', featured: true, fetchedAt: 1, media, originals: [], ...over });

test('kept files replace the links, item by item', () => {
  assert.equal(withOriginals(post()), media, 'same array when nothing is kept (memoised views)');
  const shown = withOriginals(post({ originals: ['file:///1.jpg', 'file:///2.mp4'] }));
  assert.deepEqual(shown[0], { type: 'image', url: 'file:///1.jpg', poster: 'file:///1.jpg' });
  assert.deepEqual(shown[1], { type: 'video', url: 'file:///2.mp4', poster: 'https://c/2.jpg' });
  assert.equal(withOriginals(post({ originals: [null, 'file:///2.mp4'] }))[0], media[0]);
});

test('which posts still need copies', () => {
  assert.deepEqual(missingOriginals(post({ originals: [null, 'file:///2.mp4'] })), [0]);
  assert.equal(wantsOriginals(post()), true);
  assert.equal(wantsOriginals(post({ featured: false })), false);
  assert.equal(wantsOriginals(post({ status: 'loading' })), false);
  assert.equal(wantsOriginals(post({ media: [] })), false);
  assert.equal(wantsOriginals(post({ originals: ['a', 'b'] })), false);
});

test('no download for text-only posts; a deleted one only when files were kept', () => {
  assert.equal(canDownload(post()), true);
  assert.equal(canDownload(post({ media: [] })), false);
  assert.equal(canDownload(post({ media: [], fetchedAt: null })), true, 'not read yet: may have media');
  assert.equal(canDownload(post({ status: 'sourceDeleted' })), false);
  assert.equal(canDownload(post({ status: 'sourceDeleted', originals: ['file:///1.jpg'] })), true);
});

test('sizeLabel', () => {
  assert.equal(sizeLabel(0), '0 MB');
  assert.equal(sizeLabel(2000), '不到 1 MB');
  assert.equal(sizeLabel(128 * 1048576), '128 MB');
  assert.equal(sizeLabel(1.5 * 1073741824), '1.5 GB');
});
