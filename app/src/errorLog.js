import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { addEntry, describe, formatLog } from './errorLogModel';

// The last things that went wrong, kept in one small file on the phone and shared
// only when the user asks for it (設定 › 匯出錯誤紀錄, or the screen shown when the
// app can't start). JavaScript errors only: a crash inside Android itself never
// reaches this code.
const file = () => new File(Paths.document, 'error-log.json');

function read() {
  try {
    const f = file();
    return f.exists ? JSON.parse(f.textSync()) : [];
  } catch {
    return [];
  }
}

export function logError(title, detail) {
  try {
    const f = file();
    if (!f.exists) f.create();
    f.writeSync(JSON.stringify(addEntry(read(), { at: Date.now(), title, detail: describe(detail) })));
  } catch {
    // Logging must never cause a problem of its own.
  }
}

// Errors nothing caught: written down before React Native's own handler ends the app.
export function installErrorLog() {
  const utils = globalThis.ErrorUtils;
  if (!utils?.setGlobalHandler) return;
  const previous = utils.getGlobalHandler?.();
  utils.setGlobalHandler((error, isFatal) => {
    logError(isFatal ? '閃退' : '未處理的錯誤', error);
    previous?.(error, isFatal);
  });
}

// Opens the share sheet with the log as a text file. `about`: version line.
export async function shareErrorLog(about) {
  const out = new File(Paths.cache, 'threads-error-log.txt');
  if (out.exists) out.delete();
  out.create();
  await out.write(formatLog(read(), about));
  await Sharing.shareAsync(out.uri, { mimeType: 'text/plain', dialogTitle: '匯出錯誤紀錄' });
}
