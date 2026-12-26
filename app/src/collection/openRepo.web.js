// Web build (E2E tests): keep the collection in memory.
// `?seed=N` on the page URL (performance harness, e2e/perf.cjs) starts it with
// N generated posts and two-level tags instead of an empty collection.
import { createMemoryRepo } from './repo';
import { SAMPLES } from './fetcher.web';
import { seedCollection, seedCount } from './perfSeed';

// `?fail=open` makes the first attempt fail, `?fail=draw` returns a card no screen
// can draw the first time (the error screens' tests).
let failed = false;

export async function openRepo() {
  const fail = typeof window !== 'undefined' && !failed && new URLSearchParams(window.location.search).get('fail');
  failed = true;
  if (fail === 'open') throw new Error('database disk image is malformed');
  const repo = createMemoryRepo();
  if (fail === 'draw') {
    let first = true;
    const list = repo.listPosts;
    repo.listPosts = async () => {
      if (!first) return list();
      first = false;
      return [{ id: 'x', code: 'X', url: 'https://www.threads.com/@x/post/X', author: 'x', status: 'ready', fetchedAt: 1, savedAt: 1, tagIds: null, media: null }];
    };
  }
  const n = typeof window === 'undefined' ? 0 : seedCount(window.location.search);
  if (n) {
    const { tags, posts } = seedCollection(n, { samples: SAMPLES });
    for (const tag of tags) await repo.insertTag(tag);
    for (const post of posts) await repo.insertPost(post);
    await repo.setMeta('seeded', '1'); // no default tags on top of the generated ones
    await repo.setMeta('migrated_history', '1');
  }
  return repo;
}
