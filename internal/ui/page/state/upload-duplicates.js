import { coverName, existingFolder, fileStatus, filesOf, folderName, isLyrics } from "./upload-plan.js";

/**
 * Sorts the picked files of an album by what the deck folder already holds. The
 * cover is kept only when the folder has none. Changed lyrics are apart, they are
 * asked about on their own.
 */
export function compareAlbum(entry, found, present) {
  const byStatus = Map.groupBy(entry.files, (file) => fileStatus(file, present));
  return {
    same: byStatus.get("same") ?? [],
    missing: byStatus.get("new") ?? [],
    differs: (byStatus.get("differs") ?? []).filter((file) => !isLyrics(file)),
    lyrics: (byStatus.get("differs") ?? []).filter(isLyrics),
    cover: found.cover ? null : entry.cover,
  };
}

/**
 * The name with the first free number from 2, short enough for the gateway.
 */
export function copyName(name, taken) {
  const used = new Set(taken.map((each) => each.toLowerCase()));
  for (let number = 2; ; number += 1) {
    const end = ` (${number})`;
    let base = name;
    let copy = folderName(base + end);
    while (!copy.endsWith(end)) {
      base = base.slice(0, -1);
      copy = folderName(base + end);
    }
    if (!used.has(copy.toLowerCase())) {
      return copy;
    }
  }
}

/**
 * Asks about each planned album that is on the deck. ask resolves "missing",
 * "copy", "skip" or null. Returns the plan to upload, or null when cancelled.
 * An album that cannot be compared is left as planned.
 */
export async function resolveDuplicates(api, plan, ask) {
  let folders;
  try {
    folders = await api.albums();
  } catch {
    return plan;
  }
  const taken = [...folders, ...plan].map(({ folder }) => folder);
  const resolved = [];
  for (const entry of plan) {
    const found = existingFolder(folderName(entry.folder), folders);
    const present = !entry.deck && found && await filesOf(api, found.folder).catch(() => null);
    if (!present) {
      resolved.push(entry);
      continue;
    }
    const match = compareAlbum(entry, found, present);
    const keepLyrics = () => match.lyrics.length && resolved.push({ ...entry, files: match.lyrics, cover: null });
    if (match.lyrics.length && !match.missing.length && !match.differs.length && !match.cover) {
      keepLyrics();
      continue;
    }
    const copy = copyName(found.folder, taken);
    const choice = await ask({ folder: found.folder, copy, ...match });
    if (choice === null) {
      return null;
    }
    if (choice === "copy") {
      taken.push(copy);
      resolved.push({ ...entry, folder: copy });
    } else if (choice === "missing") {
      resolved.push({ ...entry, files: [...match.missing, ...match.lyrics], cover: match.cover });
    } else {
      keepLyrics();
    }
  }
  return resolved;
}
