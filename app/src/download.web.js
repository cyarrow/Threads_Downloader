// Web build only (automated E2E tests): no photo library, so saving is a pause.
// CARBREAK posts lose the connection once, after their first file.
const STEP_MS = 400;
const broken = new Set();

export async function saveAll(code, media, indexes, onSaved) {
  for (const [k, i] of indexes.entries()) {
    await new Promise((r) => setTimeout(r, STEP_MS));
    if (code.startsWith('CARBREAK') && k === 1 && !broken.has(code)) {
      broken.add(code);
      throw new Error('網路錯誤');
    }
    onSaved(i);
  }
}
