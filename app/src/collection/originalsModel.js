// 精選保存原檔: file copies of a post's media kept on the phone, so a 精選 post
// still has all its pictures and videos after the link expires or the author
// deletes it. Pure rules; the files themselves are in originals.js.

// Media with the kept files put in: a picture shows its file, a video plays from
// its file. Items without a copy keep their link.
export function withOriginals(post) {
  const files = post.originals || [];
  if (!files.some(Boolean)) return post.media;
  return post.media.map((m, i) => (files[i] ? { ...m, url: files[i], ...(m.type === 'video' ? {} : { poster: files[i] }) } : m));
}

// Indexes of `media` that have no copy yet.
export function missingOriginals(post) {
  const files = post.originals || [];
  return post.media.map((_, i) => i).filter((i) => !files[i]);
}

export const wantsOriginals = (post) =>
  !!post.featured && !!post.code && (post.status === 'ready' || post.status === 'sourceDeleted') && missingOriginals(post).length > 0;

// Something the downloader can save: a post known to be text-only has nothing,
// and a deleted one only what was kept.
export function canDownload(post) {
  if (post.status === 'sourceDeleted') return (post.originals || []).some(Boolean);
  return !(post.status === 'ready' && post.fetchedAt && !post.media.length);
}

// 「128 MB」 for the settings row.
export function sizeLabel(bytes) {
  if (!(bytes > 0)) return '0 MB';
  const mb = bytes / 1048576;
  if (mb < 1) return '不到 1 MB';
  return mb < 1024 ? `${Math.round(mb)} MB` : `${(mb / 1024).toFixed(1)} GB`;
}
