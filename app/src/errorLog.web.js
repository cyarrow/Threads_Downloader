// Web build (E2E tests): the log stays in memory; window.__errorLog shows it.
import { addEntry, describe, formatLog } from './errorLogModel';

let entries = [];

export function logError(title, detail) {
  entries = addEntry(entries, { at: Date.now(), title, detail: describe(detail) });
}
export function installErrorLog() {}
export async function shareErrorLog(about) {
  window.__errorLog = formatLog(entries, about);
}
