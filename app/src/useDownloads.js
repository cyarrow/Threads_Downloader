import { useCallback, useEffect, useRef } from 'react';
import { leaveToThreads, systemToast } from './appExit';
import { summary } from './historyModel';
import { knownPost } from './knownPost';
import { canDownload } from './collection/originalsModel';
import { useDownloader } from './useDownloader';

// Downloads of saved cards, on top of useDownloader. A card's media is only known
// once its details are in (share links resolve then), so a download asked for
// earlier waits and starts when the card is ready, or reports that it failed.
// `notify(toast)`: in-app toast. `onLogin()`: open the login sheet (the download
// pill's 登入 action); call `resumeAfterLogin()` once the user has logged in.
export function useDownloads({ c, notify, onLogin }) {
  const { markDownloaded, readPost } = c;
  const onSaved = useCallback((entry) => markDownloaded(entry.code), [markDownloaded]);
  // A finished download: in-app toast, or (shared from Threads) a system toast
  // and back to Threads, since nothing else is queued by then.
  const onDone = useCallback(
    (result) => {
      const message = `已存到相簿：${summary(result)}`;
      if (result.fromShare) {
        systemToast(message);
        leaveToThreads();
      } else {
        notify({ message });
      }
    },
    [notify],
  );
  const dl = useDownloader({ readPost, onSaved, onDone });
  const pending = useRef(new Map()); // postId → { fromShare }
  const afterLogin = useRef(false);

  // A card that has been read: start, or say that it has nothing to download.
  const startFor = (post, { fromShare }) => {
    if (canDownload(post)) {
      dl.start(post.url, { fromShare, known: knownPost(post) });
      return;
    }
    const message = post.status === 'sourceDeleted' ? '原貼文已刪除或不公開，無法下載' : '這篇只有文字，沒有可以下載的檔案';
    if (fromShare) {
      systemToast(message);
      leaveToThreads();
    } else notify({ message });
  };
  const isRead = (post) => !!post?.code && (post.status === 'ready' || post.status === 'sourceDeleted');

  const request = (id, fromShare = false) => {
    const post = c.posts.find((p) => p.id === c.resolveId(id));
    if (isRead(post)) startFor(post, { fromShare });
    else pending.current.set(c.resolveId(id), { fromShare });
  };

  useEffect(() => {
    for (const [id, opts] of [...pending.current]) {
      const post = c.posts.find((p) => p.id === c.resolveId(id));
      if (isRead(post)) {
        pending.current.delete(id);
        startFor(post, opts);
      } else if (!post || post.status === 'failed') {
        pending.current.delete(id);
        notify({ message: '貼文讀取失敗，無法下載' });
      }
    }
  });

  const onPillAction = (kind) => {
    if (kind === 'login') {
      afterLogin.current = true;
      onLogin();
    } else dl.retry();
  };
  const resumeAfterLogin = () => {
    if (!afterLogin.current) return;
    afterLogin.current = false;
    dl.retry();
  };

  return { dl, request, onPillAction, resumeAfterLogin };
}
