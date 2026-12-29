import { createProgress } from "./upload-progress.js";

const nameBytes = 200;
const coverNames = ["cover.jpg", "cover.png", "folder.jpg", "folder.png", "front.jpg", "front.png"];
const songTypes = /\.(flac|mp3|m4a|aac|ogg|opus|wav|aiff?|wma|ape|wv)$/i;
const perFile = [400, 409, 413];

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
  const artists = new Map(items.filter(({ tags }) => tags.artist).map(({ tags }) => [lower(tags.artist), tags.artist]));
  const artist = albumartist ?? (artists.size > 1 ? "Various artists" : [...artists.values()][0]);
  return artist ? `${artist} - ${album}` : album;
}

const coverRank = (file) => coverNames.indexOf(file.name.toLowerCase());

const coversOf = (items) =>
  items.map(({ file }) => file).filter((file) => coverRank(file) >= 0).toSorted((a, b) => coverRank(a) - coverRank(b));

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
 * returned as unused.
 */
export function planFolders(items) {
  const visible = items.filter(({ file }) => !file.name.startsWith("."));
  const covers = coversOf(visible);
  const groups = Map.groupBy(visible.filter(({ file }) => coverRank(file) < 0), ({ file, tags }) =>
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
  return { plan, unused: target ? covers.slice(1) : covers };
}

const directoryOf = (file) => file.webkitRelativePath.split("/").slice(0, -1).join("/");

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
 * songs or covers are left out.
 */
export function planTree(items) {
  const visible = items.filter(({ file }) => !file.webkitRelativePath.split("/").some((part) => part.startsWith(".")));
  const songs = visible.filter(({ file }) => songTypes.test(file.name));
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
  const left = visible.map(({ file }) => file).filter((file) => !songTypes.test(file.name) && coverRank(file) < 0);
  return { plan: [...planned.values()], unused, left };
}

/**
 * "new" is sent, "same" is skipped, "differs" is reported and never replaced.
 */
export function fileStatus(file, present) {
  const found = present.find(({ name }) => name === file.name);
  return found ? (found.size === file.size ? "same" : "differs") : "new";
}

export async function filesOf(api, folder) {
  try {
    return await api.files(folder);
  } catch (error) {
    if (error.status === 404) {
      return [];
    }
    throw error;
  }
}

export const sameName = "two files have this name, only the first is uploaded";

export const coverName = (file) => (/\.png$/i.test(file.name) || file.type === "image/png" ? "cover.png" : "cover.jpg");

async function sendFile(api, folder, name, file, result, progress) {
  try {
    await api.upload(folder, name, file, (loaded) => progress.move(loaded));
    progress.move(file.size);
    result.sent += 1;
  } catch (error) {
    if (!perFile.includes(error.status)) {
      throw Object.assign(error, { file: file.name });
    }
    result.failed.push(`${name}: ${error.message.trim()}`);
  }
}

/**
 * Uploads the planned folders. It never replaces a file or a cover.
 */
export async function sendPlan(api, plan, progress = createProgress(plan)) {
  const result = { sent: 0, skipped: 0, failed: [] };
  const folders = await api.albums();
  for (const entry of plan) {
    const name = folderName(entry.folder);
    const found = existingFolder(name, folders);
    const folder = found?.folder ?? name;
    const present = await filesOf(api, folder);
    const taken = new Set();
    for (const file of entry.files) {
      progress.start(file);
      const status = taken.has(file.name) ? "taken" : fileStatus(file, present);
      taken.add(file.name);
      if (status === "new") {
        await sendFile(api, folder, file.name, file, result, progress);
        present.push({ name: file.name, size: file.size });
      } else if (status === "same") {
        result.skipped += 1;
      } else if (status === "taken") {
        result.failed.push(`${file.webkitRelativePath || file.name}: ${sameName}`);
      } else {
        result.failed.push(`${file.name}: a file of another size is there, not replaced`);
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
