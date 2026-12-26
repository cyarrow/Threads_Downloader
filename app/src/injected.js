// Script injected into the WebView that shows the Threads post. It runs inside the
// user's own logged-in Threads session and reports back what the page already
// contains: the JSON data blobs mentioning the post, and any <video> sources.
// Parsing happens on the React Native side (see threads.js) so it stays testable.
// `code` is null for /share/ links: the script then waits until Threads has
// redirected to /@user/post/CODE and reads the shortcode from the address.
//
// The post's JSON is in the page's HTML, so the script looks for it while the
// document is still arriving and reports as soon as the post itself is there,
// instead of waiting for the rest of the page, its images and scripts. To
// get there early it is injected several times while the page loads (the
// WebView's load progress), which is safe:
// - `nonce` names the request: a document already collecting for it ignores
//   the repeat, and the message carries it so a late reply is dropped.
// - `since` (epoch ms) is when the request started: a document whose navigation
//   began earlier is the previous page, still on screen when the injection lands,
//   and is left alone (it would report the previous post for a /share/ link).
const POLL_MS = 250;
const EARLY_POLL_MS = 60;
const GIVE_UP_MS = 15000;

export function collectScript(id, code, nonce = null, since = 0) {
  return `
(function () {
  var id = ${JSON.stringify(id)};
  var code = ${JSON.stringify(code)};
  var nonce = ${JSON.stringify(nonce)};
  var since = ${Number(since) || 0};
  if (since && window.performance && performance.timeOrigin && performance.timeOrigin < since - 5) return;
  if (nonce !== null) {
    if (window.__tdNonce === nonce) return;
    window.__tdNonce = nonce;
  }
  var started = Date.now();
  var tries = 0;
  function hasMedia(o) {
    return (o.video_versions && o.video_versions.length) || (o.image_versions2 && o.image_versions2.candidates) ||
      (o.carousel_media && o.carousel_media.length);
  }
  // Whether this parsed blob holds the post itself (same test as threads.js
  // findPost), not just another post or a preview that mentions it.
  function holdsPost(root, want) {
    var stack = [root];
    while (stack.length) {
      var o = stack.pop();
      if (!o || typeof o !== 'object') continue;
      if (o.code === want && 'media_type' in o && hasMedia(o)) return true;
      for (var k in o) if (o[k] && typeof o[k] === 'object') stack.push(o[k]);
    }
    return false;
  }
  // While the HTML is arriving: the one blob with the post in it, or null. A
  // blob that is only half here doesn't parse and is looked at again next time.
  function early() {
    var m = location.pathname.match(/\\/post\\/([A-Za-z0-9_-]+)/);
    var want = code || (m && m[1]);
    if (!want) return null;
    var scripts = document.querySelectorAll('script[type="application/json"]');
    for (var i = 0; i < scripts.length; i++) {
      var s = scripts[i];
      if (s.__tdSeen === nonce) continue;
      var t = s.textContent || '';
      if (t.indexOf(want) === -1) continue;
      try {
        var root = JSON.parse(t);
        s.__tdSeen = nonce;
        if (holdsPost(root, want)) return { code: want, json: [t] };
      } catch (e) {}
    }
    return null;
  }
  function report(c, json, videos, loggedOut) {
    window.ReactNativeWebView.postMessage(JSON.stringify({
      id: id, nonce: nonce, code: c, json: json, videos: videos, loggedOut: loggedOut
    }));
  }
  function collect() {
    if (document.readyState === 'loading') {
      var hit = early();
      if (hit) report(hit.code, hit.json, [], false);
      else setTimeout(collect, ${EARLY_POLL_MS});
      return;
    }
    tries++;
    var loggedOut = /\\/login/.test(location.pathname);
    if (!code) {
      var m = location.pathname.match(/\\/post\\/([A-Za-z0-9_-]+)/);
      if (m && tries > 1) {
        // Arrived via in-page navigation, so the post's data isn't embedded in this
        // document. Reload once; the fresh page load gets injected again.
        var key = 'td-reloaded-' + id + '-' + nonce;
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, '1');
          location.replace(location.href);
          return;
        }
      }
      if (m) code = m[1];
    }
    var json = [];
    if (code) {
      document.querySelectorAll('script[type="application/json"]').forEach(function (s) {
        var t = s.textContent || '';
        if (t.indexOf(code) !== -1 && (t.indexOf('video_versions') !== -1 || t.indexOf('image_versions2') !== -1)) {
          json.push(t);
        }
      });
    }
    var videos = [];
    document.querySelectorAll('video').forEach(function (v) {
      if (v.currentSrc) videos.push(v.currentSrc);
      if (v.src) videos.push(v.src);
    });
    if (json.length || loggedOut || Date.now() - started >= ${GIVE_UP_MS}) {
      report(code, json, code ? videos : [], loggedOut);
    } else {
      setTimeout(collect, ${POLL_MS});
    }
  }
  collect();
})();
true;
`;
}
