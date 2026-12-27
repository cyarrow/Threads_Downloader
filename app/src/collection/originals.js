import { Directory, File, Paths } from 'expo-file-system';
import { fileName } from '../threads';

// Files of 精選保存原檔 (originalsModel.js): documents/originals/<code>/<file>.
const root = () => new Directory(Paths.document, 'originals');
const folder = (code) => new Directory(root(), String(code).replace(/[^A-Za-z0-9_-]/g, '_'));

// Downloads one media item. Returns its file:// URI, or null (expired link, no
// network, phone full); a half download never takes a finished file's place.
export async function saveOriginal(code, index, media) {
  try {
    const dir = folder(code);
    dir.create({ intermediates: true, idempotent: true });
    const name = fileName(code, index, media);
    const part = new File(dir, `${name}.part`);
    if (part.exists) part.delete();
    const fresh = await File.downloadFileAsync(media.url, part);
    const target = new File(dir, name);
    if (target.exists) target.delete();
    fresh.rename(name);
    return new File(dir, name).uri;
  } catch {
    return null;
  }
}

function drop(dir) {
  try {
    if (dir.exists) dir.delete();
  } catch {
    // Nothing more we can do.
  }
}

export const deleteOriginals = (code) => code && drop(folder(code));
export const deleteAllOriginals = () => drop(root());

export function originalsSize() {
  try {
    const dir = root();
    return dir.exists ? dir.size || 0 : 0;
  } catch {
    return 0;
  }
}
