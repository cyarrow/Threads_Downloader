// Web build (E2E tests): remembers which files were "kept" in memory.
// window.__originals lists them.
const kept = new Map();
if (typeof window !== 'undefined') window.__originals = () => [...kept.keys()];

export async function saveOriginal(code, index, media) {
  kept.set(`${code}/${index}`, media.url);
  return media.url;
}
export function deleteOriginals(code) {
  for (const k of [...kept.keys()]) if (k.startsWith(`${code}/`)) kept.delete(k);
}
export function deleteAllOriginals() {
  kept.clear();
}
export const originalsSize = () => kept.size * 1048576;
