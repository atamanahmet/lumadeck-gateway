const queueLimit = 500;
const noFolder = "No folder";
const various = "Various artists";

export const folderOf = (path) => path.slice(0, Math.max(0, path.lastIndexOf("/")));

const lastPart = (folder) => folder.slice(folder.lastIndexOf("/") + 1) || noFolder;

/**
 * The value all songs have, null when they differ or have none.
 */
function shared(songs, field) {
  const first = songs[0][field];
  return songs.every((song) => song[field] === first) ? first : null;
}

const joiner = /^(?:\s*(?:,|&)|\s+(?:with|and|feat\.?|ft\.?|featuring)\s)/i;

/**
 * The one artist of an album. An artist whose name starts all the others, then
 * "with", "&" and the like, is the album artist.
 */
export function mainArtist(names) {
  const artists = [...new Map(names.filter(Boolean).map((name) => [name.toLowerCase(), name])).values()];
  const lead = artists.toSorted((a, b) => a.length - b.length)[0];
  if (!lead) {
    return null;
  }
  const start = lead.toLowerCase();
  const leads = artists.every((name) => name === lead
    || (name.toLowerCase().startsWith(start) && joiner.test(name.slice(lead.length))));
  return leads ? lead : various;
}

const inAlbumOrder = (a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.title.localeCompare(b.title);

export const albumTag = (songs) => shared(songs, "album");

/**
 * Groups the songs by folder. Naming "tag" uses the album tag when all songs of
 * a folder share it. choices holds another naming for single folders.
 */
export function albumsOf(songs, naming, choices = {}) {
  const folders = Map.groupBy(songs, (song) => folderOf(song.path));
  return [...folders].map(([folder, list]) => ({
    folder,
    title: ((choices[folder] ?? naming) === "tag" && folder && albumTag(list)) || lastPart(folder),
    artist: mainArtist(list.map((song) => song.artist)),
    year: shared(list, "year"),
    plays: list.reduce((sum, song) => sum + song.plays, 0),
    added: Math.max(...list.map((song) => song.added)),
    genres: [...new Set(list.flatMap((song) => song.genres))],
    songs: list.toSorted(inAlbumOrder),
  }));
}

export const genresOf = (songs) => [...new Set(songs.flatMap((song) => song.genres))].sort((a, b) => a.localeCompare(b));

const text = (a, b) => (a === null) - (b === null) || (a ?? "").localeCompare(b ?? "");
const most = (a, b) => (b ?? -Infinity) - (a ?? -Infinity) || 0;

const byAlbum = (a, b) => text(a.album ?? null, b.album ?? null)
  || folderOf(a.path ?? "").localeCompare(folderOf(b.path ?? "")) || inAlbumOrder(a, b);

const orders = {
  title: (a, b) => text(a.title, b.title),
  album: byAlbum,
  artist: (a, b) => text(a.artist, b.artist),
  year: (a, b) => most(a.year, b.year),
  plays: (a, b) => most(a.plays, b.plays),
  added: (a, b) => most(a.added, b.added),
};

/**
 * Filters and sorts songs or albums. An unknown sort keeps the given order.
 */
export function shown(items, { search = "", genre = "", sort = "" }) {
  const wanted = search.trim().toLowerCase();
  const found = items.filter((item) =>
    (!genre || item.genres.includes(genre)) &&
    (!wanted || [item.title, item.artist, item.album, item.folder].some((value) => value?.toLowerCase().includes(wanted))));
  const order = orders[sort];
  return order ? found.sort((a, b) => order(a, b) || text(a.title, b.title)) : found;
}

/**
 * The paths to play for a tap. "list" continues down the shown list.
 */
export function queueFrom(paths, path, mode) {
  const at = paths.indexOf(path);
  return mode === "song" || at < 0 ? [path] : paths.slice(at, at + queueLimit);
}

/**
 * The queue of the Play button: the last song of this device, else the first
 * shown one. A last song outside the shown list continues in its folder.
 */
export function startQueue({ songs, paths, last, mode }) {
  const path = songs.some((song) => song.path === last) ? last : paths[0];
  if (!path) {
    return [];
  }
  const folder = () => songs.filter((song) => folderOf(song.path) === folderOf(path)).sort(inAlbumOrder).map((song) => song.path);
  return queueFrom(paths.includes(path) ? paths : folder(), path, mode);
}

/**
 * Where to show the playing file: the list it was started from, else its album.
 */
export function placeOf(path, from) {
  const wholeGrid = from?.tab === "albums" && from.open === null;
  if (from?.paths.includes(path) && !wholeGrid) {
    return { tab: from.tab, open: from.open };
  }
  return { tab: "albums", open: folderOf(path) };
}

export const songsUnder = (songs, folder) => songs.filter((song) => song.path.startsWith(`${folder}/`)).length;
