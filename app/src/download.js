import { Directory, File, Paths } from 'expo-file-system';
import { Album, Asset, requestPermissionsAsync } from 'expo-media-library';
import { pipeline } from './downloadPlan';
import { fileName } from './threads';

const ALBUM = 'Threads';

async function findAlbum() {
  try {
    return await Album.get(ALBUM);
  } catch {
    return null; // e.g. no read access to the library; we'll create it instead
  }
}

// Saves a downloaded file into the "Threads" album when possible. The album is
// only a convenience, so any failure leaves the file in the default location.
async function saveToLibrary(uri, album) {
  if (album) {
    try {
      return { asset: await Asset.create(uri, album), album };
    } catch {
      // Fall through to a plain save.
    }
  }
  const asset = await Asset.create(uri);
  if (album) return { asset, album };
  try {
    return { asset, album: await Album.create(ALBUM, [asset], true) };
  } catch {
    return { asset, album: null };
  }
}

// Files of one post downloaded side by side.
const PARALLEL = 3;

const isLocal = (url) => url.startsWith('file:');

// Saves the given `indexes` of a post's `media` to the photo library. The files
// download a few at a time but are added in the post's order, so the album keeps
// it. `onSaved(index)` is called after each one; when a file fails, the ones
// reported so far are in the album and the rest can be asked for again.
export async function saveAll(code, media, indexes, onSaved) {
  const { granted } = await requestPermissionsAsync(true);
  if (!granted) {
    const error = new Error('需要相簿權限才能儲存媒體');
    error.permission = true;
    throw error;
  }

  const dir = new Directory(Paths.cache, 'threads');
  if (!dir.exists) dir.create();
  const drop = (file) => {
    try {
      if (file.exists) file.delete();
    } catch {
      // Left in the cache folder, which Android clears.
    }
  };

  let album = await findAlbum();
  await pipeline(indexes.length, PARALLEL, {
    prepare: async (k) => {
      const i = indexes[k];
      const target = new File(dir, fileName(code, i, media[i]));
      if (target.exists) target.delete();
      if (isLocal(media[i].url)) {
        // Kept on the phone already (精選保存原檔).
        await new File(media[i].url).copy(target);
        return target;
      }
      return File.downloadFileAsync(media[i].url, target);
    },
    commit: async (k, file) => {
      try {
        ({ album } = await saveToLibrary(file.uri, album));
      } finally {
        drop(file);
      }
      onSaved(indexes[k]);
    },
    discard: drop,
  });
}
