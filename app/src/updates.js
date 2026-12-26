// Checks GitHub Releases for a newer APK. CI publishes each main-branch build as a
// release tagged `build-<run number>` with the APK attached.

export function parseRelease(rel) {
  if (!rel || rel.draft || rel.prerelease) return null;
  const m = String(rel.tag_name || '').match(/^build-(\d+)$/);
  // Only an APK attached to a GitHub release is offered (the app downloads and
  // installs it; Android then checks it is signed with the installed app's key).
  const apk = (rel.assets || []).find(
    (a) => /\.apk$/i.test(a.name || '') && /^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//.test(a.browser_download_url || ''),
  );
  if (!m || !apk) return null;
  return {
    build: Number(m[1]),
    name: rel.name || rel.tag_name,
    notes: (rel.body || '').trim(),
    apkUrl: apk.browser_download_url,
    size: Number(apk.size) || 0,
    pageUrl: rel.html_url,
  };
}

// How long a successful check counts when the app comes back to the foreground.
export const RECHECK_MS = 60 * 60 * 1000;

// Resolves to { status: 'newer' | 'latest' | 'failed', release }. Never throws: an
// update check must not get in the way of anything. A failed check says so, since
// 「已是最新版本」 without having asked would hide real updates.
export async function checkForUpdate(repo, currentBuild, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return { status: 'failed', release: null };
    const release = parseRelease(await res.json());
    return release && release.build > currentBuild ? { status: 'newer', release } : { status: 'latest', release: null };
  } catch {
    return { status: 'failed', release: null };
  }
}
