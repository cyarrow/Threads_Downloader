// A saved card's media can be downloaded straight away when it was read
// recently: Threads' media links are signed and expire, but within a few hours
// of the card being read they still work, so the downloader can skip loading
// the post's page a second time. Older cards (or cards without media links)
// return null and the downloader reads the page as before; a known post whose
// links fail anyway is read again too (useDownloader). Pure: Node-testable.
import { withOriginals } from './collection/originalsModel.js';

export const FRESH_MS = 3 * 60 * 60 * 1000;

export function knownPost(post, now = Date.now()) {
  if (!post?.code) return null;
  const details = { code: post.code, url: post.url, author: post.author || null, caption: post.caption || null };
  // 精選保存原檔: files already on the phone need neither the page nor its links.
  const kept = (post.originals || []).some(Boolean) ? withOriginals(post).filter((m) => m.url.startsWith('file:')) : [];
  if (kept.length && (kept.length === post.media.length || post.status === 'sourceDeleted')) return { ...details, media: kept };
  if (post.status !== 'ready' || !post.fetchedAt) return null;
  const age = now - post.fetchedAt;
  if (age < 0 || age > FRESH_MS) return null; // a date in the future says nothing
  const media = Array.isArray(post.media) ? post.media : [];
  if (!media.length || !media.every((m) => /^https?:\/\//.test(m?.url || ''))) return null;
  return { ...details, media };
}
