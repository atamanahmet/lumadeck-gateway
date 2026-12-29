const nameBytes = 200;
const coverNames = ["cover.jpg", "cover.png"];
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

/**
 * Sorts picked files into album folders by their tags.
 */
export function planFolders(items) {
  const groups = Map.groupBy(items.filter(({ file }) => !file.name.startsWith(".")), ({ file, tags }) =>
    tags.album ? `${lower(tags.album)}\n${lower(tags.albumartist)}` : `\n\n${tags.title ?? file.name}`);
  const planned = new Map();
  const covers = [];
  for (const group of groups.values()) {
    const [{ file, tags }] = group;
    if (!tags.album && coverNames.includes(file.name.toLowerCase())) {
      covers.push(file);
      continue;
    }
    const name = folderName(tags.album ? albumName(group) : (tags.title ?? file.name.replace(/\.[^.]*$/, "")));
    const entry = planned.get(lower(name)) ?? { folder: name, files: [], cover: null };
    entry.files.push(...group.map((item) => item.file));
    planned.set(lower(name), entry);
  }
  const plan = [...planned.values()];
  if (plan.length === 1) {
    plan[0].cover = covers[0] ?? null;
  }
  return plan;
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

export const coverName = (file) => (file.type === "image/png" ? "cover.png" : "cover.jpg");

async function sendFile(api, folder, name, file, result) {
  try {
    await api.upload(folder, name, file);
    result.sent += 1;
  } catch (error) {
    if (!perFile.includes(error.status)) {
      throw error;
    }
    result.failed.push(`${name}: ${error.message.trim()}`);
  }
}

/**
 * Uploads the planned folders. It never replaces a file or a cover.
 */
export async function sendPlan(api, plan, report) {
  const result = { sent: 0, skipped: 0, failed: [] };
  const folders = await api.albums();
  for (const entry of plan) {
    const name = folderName(entry.folder);
    const found = existingFolder(name, folders);
    const folder = found?.folder ?? name;
    const present = await filesOf(api, folder);
    for (const file of entry.files) {
      const status = fileStatus(file, present);
      if (status === "new") {
        report(`Uploading ${file.name} to ${folder}`);
        await sendFile(api, folder, file.name, file, result);
        present.push({ name: file.name, size: file.size });
      } else if (status === "same") {
        result.skipped += 1;
      } else {
        result.failed.push(`${file.name}: a file of another size is there, not replaced`);
      }
    }
    if (entry.cover && found?.cover) {
      result.failed.push(`${folder}: has a cover, not replaced`);
    } else if (entry.cover) {
      await sendFile(api, folder, coverName(entry.cover), entry.cover, result);
      folders.push({ folder, cover: "new" });
    }
  }
  return result;
}
