import { folderOf } from "./library.js";
import { deckFolder, fileStatus, filesOf, hasSong, isLyrics } from "./upload-plan.js";

const reachable = (folder) => !/[\/\\]/.test(folder);

/**
 * Finds the deck folder of lyrics picked without their song. Returns one entry
 * per folder, and the files with no song, songs in several folders, or a song in
 * a folder the upload cannot reach.
 */
export function matchDeck(lyrics, songs) {
  const entries = new Map();
  const none = [];
  const many = [];
  const unreachable = [];
  for (const file of lyrics) {
    const found = new Set(songs.filter(({ path }) => hasSong(file, [path.slice(path.lastIndexOf("/") + 1)]))
      .map(({ path }) => folderOf(path)));
    const [folder] = found;
    if (found.size !== 1) {
      (found.size ? many : none).push(file);
    } else if (reachable(folder)) {
      const entry = entries.get(folder) ?? { folder, files: [], cover: null, deck: true };
      entry.files.push(file);
      entries.set(folder, entry);
    } else {
      unreachable.push(file);
    }
  }
  return { entries: [...entries.values()], none, many, unreachable };
}

/**
 * The planned lyrics whose deck file has other content.
 */
export async function lyricsToReplace(api, plan) {
  const folders = await api.albums();
  const differs = [];
  for (const entry of plan) {
    const lyrics = entry.files.filter(isLyrics);
    if (lyrics.length) {
      const present = await filesOf(api, deckFolder(entry, folders));
      differs.push(...lyrics.filter((file) => fileStatus(file, present) === "differs"));
    }
  }
  return differs;
}
