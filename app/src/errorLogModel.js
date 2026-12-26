// Pure part of the error log (errorLog.js). Node-testable.

export const LOG_MAX = 100;
const DETAIL_MAX = 1500;

// Text for whatever was thrown: an Error's message and the top of its stack.
export function describe(detail) {
  if (detail == null) return '';
  const text = detail instanceof Error || detail?.stack ? `${detail.name || 'Error'}: ${detail.message}\n${detail.stack || ''}` : String(detail);
  return text.slice(0, DETAIL_MAX);
}

// Newest last. The same thing again right away only counts up.
export function addEntry(list, entry, max = LOG_MAX) {
  const entries = Array.isArray(list) ? list : [];
  const last = entries[entries.length - 1];
  if (last && last.title === entry.title && last.detail === entry.detail) {
    return [...entries.slice(0, -1), { ...last, at: entry.at, times: (last.times || 1) + 1 }];
  }
  return [...entries, entry].slice(-max);
}

export function formatLog(entries, about = '') {
  const lines = (Array.isArray(entries) ? entries : []).map((e) => {
    const times = e.times > 1 ? `（${e.times} 次）` : '';
    return `[${new Date(e.at).toISOString()}] ${e.title}${times}${e.detail ? `\n${e.detail}` : ''}`;
  });
  return [`Threads 收藏 錯誤紀錄 ${about}`.trim(), '', ...(lines.length ? lines : ['沒有錯誤紀錄。'])].join('\n');
}
