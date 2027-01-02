import { mainArtist } from "./library.js";
import { createProgress } from "./upload-progress.js";
import { alwaysAllowed, endingOf } from "./upload-types.js";

const nameBytes = 200;
const coverNames = ["cover.jpg", "cover.png", "folder.jpg", "folder.png", "front.jpg", "front.png"];
const songTypes = /\.(flac|mp3|m4a|aac|ogg|opus|wav|aiff?|wma|ape|wv)$/i;
const perFile = [400, 413];
const exists = 409;

/**
 * A folder name the gateway takes.
 */
export function folderName(wanted) {
  let name = wanted.replace(/[\/\\]/g, "-").replace(/\p{C}/gu, "").trim().replace(/^\.+/, "");
  while (new TextEncoder().encode(name).length > nameBytes) {
    name = name.slice(0, -1);
  }
  return name.trim() || "Unknown";
}

export const existingFolder = (name, folders) =>
  folders.find(({ folder }) => folder.toLowerCase() === name.toLowerCase());

const lower = (value) => value?.toLowerCase() ?? "";

function albumName(items) {
  const { album, albumartist } = items[0].tags;
  const artist = albumartist ?? mainArtist(items.map(({ tags }) => tags.artist));
  return artist ? `${artist} - ${album}` : album;
}

const coverRank = (file) => coverNames.indexOf(file.name.toLowerCase());

const coversOf = (items) =>
  items.map(({ file }) => file).filter((file) => coverRank(file) >= 0).toSorted((a, b) => coverRank(a) - coverRank(b));

export const isLyrics = (file) => endingOf(file.name) === "lrc";

const stemOf = (name) => name.replace(/\.[^.]*$/, "");

/**
 * The name on the deck. Lyrics are only found with a lowercase ending.
 */
export const deckName = (file) => (isLyrics(file) ? `${stemOf(file.name)}.lrc` : file.name);

/**
 * Whether one of these names is the song of the lyrics file.
 */
export const hasSong = (lyrics, names) =>
  names.some((name) => !alwaysAllowed.includes(endingOf(name)) && stemOf(name) === stemOf(lyrics.name));

const directoryOf = (file) => (file.webkitRelativePath ?? "").split("/").slice(0, -1).join("/");

/**
 * Adds each lyrics file to the folder of its song, first the song beside it.
 * Returns the ones whose song is not picked.
 */
function placeLyrics(plan, lyrics) {
  const unplaced = [];
  for (const file of lyrics) {
    const matches = plan.filter((entry) => hasSong(file, entry.files.map(({ name }) => name)));
    const near = matches.find((entry) =>
      entry.files.some((song) => directoryOf(song) === directoryOf(file) && hasSong(file, [song.name])));
    const entry = near ?? matches[0];
    if (entry) {
      entry.files.push(file);
    } else {
      unplaced.push(file);
    }
  }
  return unplaced;
}

const albumKey = ({ album, albumartist }) => `${lower(album)}\n${lower(albumartist)}`;

/**
 * Adds a group of files to the folder of that name, and returns the folder.
 */
function addFolder(planned, wanted, group) {
  const name = folderName(wanted);
  const entry = planned.get(lower(name)) ?? { folder: name, files: [], cover: null };
  entry.files.push(...group.map((item) => item.file));
  planned.set(lower(name), entry);
  return entry;
}

/**
 * Sorts picked files into album folders by their tags. A picked cover goes to
 * the only tagged album, else to the only folder. Covers with no place are
 * returned as unused, lyrics without a picked song as loose.
 */
export function planFolders(items) {
  const visible = items.filter(({ file }) => !file.name.startsWith("."));
  const covers = coversOf(visible);
  const lyrics = visible.map(({ file }) => file).filter(isLyrics);
  const groups = Map.groupBy(visible.filter(({ file }) => coverRank(file) < 0 && !isLyrics(file)), ({ file, tags }) =>
    tags.album ? albumKey(tags) : `\n\n${tags.title ?? file.name}`);
  const planned = new Map();
  const albums = new Set();
  for (const group of groups.values()) {
    const [{ file, tags }] = group;
    const entry = addFolder(planned, tags.album ? albumName(group) : (tags.title ?? file.name.replace(/\.[^.]*$/, "")), group);
    if (tags.album) {
      albums.add(entry);
    }
  }
  const plan = [...planned.values()];
  const [target] = albums.size === 1 ? albums : plan.length === 1 ? plan : [];
  if (target) {
    target.cover = covers[0] ?? null;
  }
  const loose = placeLyrics(plan, lyrics);
  return { plan, unused: target ? covers.slice(1) : covers, loose };
}

/**
 * The names for directories of untagged songs. A name used by two directories
 * takes the whole path, so they stay apart.
 */
function directoryNames(directories) {
  const last = (directory) => directory.split("/").at(-1);
  const count = Map.groupBy(directories, (directory) => lower(last(directory)));
  return new Map(directories.map((directory) =>
    [directory, count.get(lower(last(directory))).length > 1 ? directory.split("/").join(" - ") : last(directory)]));
}

/**
 * Plans a picked folder. Tagged songs go by their tags, other songs stay with
 * their directory, and a cover goes to the songs beside it. Files that are not
 * songs or covers are left out. types is the upload list of the deck, when known.
 */
export function planTree(items, types) {
  const visible = items.filter(({ file }) => !file.webkitRelativePath.split("/").some((part) => part.startsWith(".")));
  const isSong = (file) => coverRank(file) < 0 && !isLyrics(file) && (types
    ? types.includes(endingOf(file.name)) : songTypes.test(file.name));
  const songs = visible.filter(({ file }) => isSong(file));
  const groups = [...Map.groupBy(songs, ({ file, tags }) =>
    tags.album ? albumKey(tags) : `\n\n${directoryOf(file)}`).values()];
  const names = directoryNames(groups.filter(([{ tags }]) => !tags.album).map(([{ file }]) => directoryOf(file)));
  const planned = new Map();
  const beside = new Map();
  for (const group of groups) {
    const [{ file, tags }] = group;
    const entry = addFolder(planned, tags.album ? albumName(group) : names.get(directoryOf(file)), group);
    for (const item of group) {
      const directory = directoryOf(item.file);
      beside.set(directory, (beside.get(directory) ?? new Set()).add(entry));
    }
  }
  const unused = [];
  for (const cover of coversOf(visible)) {
    const [entry, ...others] = beside.get(directoryOf(cover)) ?? [];
    if (entry && !others.length && !entry.cover) {
      entry.cover = cover;
    } else {
      unused.push(cover);
    }
  }
  const loose = placeLyrics([...planned.values()], visible.map(({ file }) => file).filter(isLyrics));
  const left = visible.map(({ file }) => file).filter((file) => !isSong(file) && !isLyrics(file) && coverRank(file) < 0);
  return { plan: [...planned.values()], unused, left, loose };
}

/**
 * All planned files in one folder, with the first cover.
 */
export const mergePlan = (plan, name) => ({
  folder: folderName(name),
  files: plan.flatMap((entry) => entry.files),
  cover: plan.find((entry) => entry.cover)?.cover ?? null,
});

/**
 * "new" is sent, "same" is skipped, "differs" is reported and never replaced.
 */
export function fileStatus(file, present) {
  const found = present.find(({ name }) => name === deckName(file));
  return found ? (found.size === file.size ? "same" : "differs") : "new";
}

export async function filesOf(api, folder) {
  if (!folder) {
    return [];
  }
  try {
    return await api.files(folder);
  } catch (error) {
    if (error.status === 404) {
      return [];
    }
    throw error;
  }
}

/**
 * The folder an entry uploads to. A deck entry names it exactly, "" is the music
 * folder itself.
 */
export function deckFolder(entry, folders) {
  if (entry.deck) {
    return entry.folder;
  }
  const name = folderName(entry.folder);
  return existingFolder(name, folders)?.folder ?? name;
}

export const sameName = "two files have this name, only the first is uploaded";

export const coverName = (file) => (/\.png$/i.test(file.name) || file.type === "image/png" ? "cover.png" : "cover.jpg");

async function sendFile(api, folder, name, file, result, progress, replace = false) {
  try {
    await api.upload(folder, name, file, (loaded) => progress.move(loaded), ...(replace ? [undefined, true] : []));
    progress.move(file.size);
    result.sent += 1;
  } catch (error) {
    if (error.status === exists && replace) {
      result.failed.push(`${name}: not replaced, the gateway may need an update`);
    } else if (error.status === exists) {
      progress.move(file.size);
      result.skipped += 1;
      result.present.push(`${name}: already on the deck`);
    } else if (perFile.includes(error.status)) {
      result.failed.push(`${name}: ${error.message.trim()}`);
    } else {
      throw Object.assign(error, { file: file.name });
    }
  }
}

/**
 * Uploads the planned folders. It replaces only the lyrics in replace, and never
 * another file or a cover.
 */
export async function sendPlan(api, plan, progress = createProgress(plan), replace = new Set()) {
  const result = { sent: 0, skipped: 0, failed: [], present: [] };
  const folders = await api.albums();
  for (const entry of plan) {
    const folder = deckFolder(entry, folders);
    const found = existingFolder(folder, folders);
    const present = await filesOf(api, folder);
    const taken = new Set();
    for (const file of entry.files) {
      progress.start(file);
      const sentAs = deckName(file);
      const status = taken.has(sentAs) ? "taken" : fileStatus(file, present);
      taken.add(sentAs);
      if (status === "new") {
        await sendFile(api, folder, sentAs, file, result, progress);
        present.push({ name: sentAs, size: file.size });
      } else if (status === "differs" && isLyrics(file)) {
        if (replace.has(file)) {
          await sendFile(api, folder, sentAs, file, result, progress, true);
        } else {
          result.skipped += 1;
        }
      } else if (status === "same") {
        result.skipped += 1;
      } else if (status === "taken") {
        result.failed.push(`${file.webkitRelativePath || file.name}: ${sameName}`);
      } else {
        result.failed.push(`${sentAs}: a file of another size is there, not replaced`);
      }
      progress.end();
    }
    if (entry.cover) {
      progress.start(entry.cover);
      if (found?.cover) {
        result.failed.push(`${folder}: has a cover, not replaced`);
      } else {
        await sendFile(api, folder, coverName(entry.cover), entry.cover, result, progress);
        folders.push({ folder, cover: "new" });
      }
      progress.end();
    }
  }
  return result;
}
