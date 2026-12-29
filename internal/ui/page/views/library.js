import { albumArt, albumCard } from "../components/albums.js";
import { createButton } from "../components/button.js";
import { createChoice } from "../components/choice.js";
import { element } from "../components/element.js";
import { markPlaying, songRow } from "../components/songs.js";
import { albumsOf, genresOf, queueFrom, shown, songsUnder, startQueue } from "../state/library.js";

const tabs = [["albums", "Albums"], ["songs", "Songs"], ["playlist", "Playlist"]];
const modes = [["list", "Whole list"], ["song", "This song only"]];
const sorts = [["title", "Title"], ["artist", "Artist"], ["year", "Year"], ["plays", "Most played"], ["added", "Added"]];

function select(label, onChange) {
  const node = element("select");
  node.setAttribute("aria-label", label);
  node.addEventListener("change", () => onChange(node.value));
  return node;
}

function fill(node, label, options, value) {
  node.replaceChildren(...options.map(([each, text]) => new Option(`${label}: ${text}`, each)));
  node.value = value;
}

export function createLibrary(actions, addMusic) {
  const ui = { tab: "albums", open: null, adding: false, edit: false, search: "", genre: "", sort: "title", order: "", mode: null };
  let view = null;
  let drawn = "";
  let paths = [];

  const change = (values) => {
    Object.assign(ui, values);
    draw();
  };
  const button = (label, onClick) => {
    const node = createButton({ label, name: "library-action", onClick });
    node.dataset.key = label;
    return node;
  };

  const add = button("Add music", () => change({ adding: !ui.adding }));
  const tab = createChoice({ name: "library-tab", label: "Library view", options: tabs,
    onPick: (value) => change({ tab: value, open: null, edit: false }) });
  const search = element("input", "search");
  search.type = "search";
  search.placeholder = "Search";
  search.setAttribute("aria-label", "Search");
  search.addEventListener("input", () => change({ search: search.value }));
  const sort = select("Sort", (value) => change(ui.tab === "playlist" ? { order: value } : { sort: value }));
  const genre = select("Genre", (value) => change({ genre: value }));
  const filters = element("div", "filters", sort, genre);
  const mode = createChoice({ name: "library-mode", label: "A tap on a song plays", options: modes,
    onPick: (value) => change({ mode: value }) });
  const header = element("div", "library-content");
  const content = element("div", "library-content");
  const body = element("div", "library-body",
    add, addMusic.element, tab.element, search, filters, header, mode.element, content);

  const currentMode = () => ui.mode ?? view.tapPlays;
  const play = (path) => actions.onPlayPaths(queueFrom(paths, path, currentMode()));
  const main = element("main", "library", body);

  function rows(songs, { numbered, remove }) {
    paths = songs.map((song) => song.path);
    return element("ul", "song-list", ...songs.map((song, index) => {
      const list = [];
      if (ui.edit) {
        list.push(remove);
      } else if (view.can("addToPlaylist") && ui.tab !== "playlist") {
        list.push({ label: "+", name: "Add to playlist", onClick: () => actions.onAdd([song.path]) });
      }
      return songRow(song, {
        number: numbered ? (numbered === "position" ? index + 1 : (song.number ?? "")) : "",
        onPlay: () => play(song.path),
        actions: list.map((action) => ({ ...action, onClick: () => action.onClick(song) })),
      });
    }));
  }

  const deleteSong = {
    label: "Delete",
    name: "Delete",
    onClick: (song) => confirm(`Delete the song "${song.title}"? This cannot be undone.`) && actions.onDelete(song.path),
  };
  const removeEntry = {
    label: "Remove",
    name: "Remove",
    onClick: (song) => confirm(`Remove "${song.title}" from the playlist?`) && actions.onRemove(song.path),
  };

  function editButton(feature) {
    return view.can(feature) ? [button(ui.edit ? "Done" : "Edit", () => change({ edit: !ui.edit }))] : [];
  }

  function deleteFolder(album) {
    const songs = songsUnder(view.songs, album.folder);
    const question = `Delete the folder "${album.folder}"? ${songs} songs, with those in subfolders, ` +
      "and every other file in it are deleted. This cannot be undone.";
    if (confirm(question)) {
      actions.onDelete(album.folder);
      change({ open: null, edit: false });
    }
  }

  function coverPicker(album) {
    const input = element("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png";
    input.addEventListener("change", () => input.files[0] && actions.onCover(album.folder, input.files[0]));
    return element("label", "picker", element("span", "", "Change cover"), input);
  }

  function albumPage(album) {
    const details = [album.artist, album.year, album.songs.length === 1 ? "1 song" : `${album.songs.length} songs`];
    const head = element("div", "album-head", albumArt(album, view.coverOf(album.folder)),
      element("div", "", element("h2", "", album.title), element("p", "", details.filter(Boolean).join(", "))));
    const tools = [...editButton("deleteMusic")];
    if (view.can("addToPlaylist")) {
      tools.push(button("Add folder to playlist", () => actions.onAdd(album.songs.map((song) => song.path))));
    }
    if (ui.edit && album.folder) {
      tools.push(button("Delete folder", () => deleteFolder(album)));
      if (view.can("changeCover") && !album.folder.includes("/")) {
        tools.push(coverPicker(album));
      }
    }
    header.replaceChildren(button("All albums", () => change({ open: null, edit: false })), head);
    return [...tools, rows(album.songs, { numbered: "tag", remove: deleteSong })];
  }

  function grid(albums) {
    const list = shown(albums, ui);
    paths = list.flatMap((album) => album.songs.map((song) => song.path));
    return [element("ul", "album-grid", ...list.map((album) =>
      albumCard(album, view.coverOf(album.folder), () => change({ open: album.folder, edit: false }))))];
  }

  function playlistPage() {
    const known = new Map(view.songs.map((song) => [song.path, song]));
    const songs = shown(view.playlist.map((path) => known.get(path)).filter(Boolean), { ...ui, sort: ui.order });
    const list = rows(songs, { numbered: "position", remove: removeEntry });
    return [button("Play all", () => actions.onPlayPaths(queueFrom(paths, paths[0], "list"))),
      ...editButton("removeFromPlaylist"), list];
  }

  function page() {
    if (!view.songs) {
      paths = [];
      return [element("p", "", "Loading")];
    }
    if (ui.tab === "songs") {
      return [...editButton("deleteMusic"), rows(shown(view.songs, ui), { numbered: false, remove: deleteSong })];
    }
    if (ui.tab === "playlist") {
      return playlistPage();
    }
    const albums = albumsOf(view.songs, view.naming);
    const open = albums.find((album) => album.folder === ui.open);
    return open ? albumPage(open) : grid(albums);
  }

  /**
   * Builds the page again only on change, and keeps the focus on the same button.
   */
  function draw() {
    const inAlbum = ui.tab === "albums" && ui.open !== null;
    const key = JSON.stringify([ui, view.version, view.coverCount, view.naming, view.can("deleteMusic"), view.can("addToPlaylist")]);
    add.hidden = !view.can("addMusic");
    addMusic.element.hidden = !ui.adding || add.hidden;
    add.textContent = ui.adding ? "Back to the library" : "Add music";
    for (const node of [tab.element, search, filters, header, mode.element, content]) {
      node.hidden = ui.adding;
    }
    if (inAlbum) {
      tab.element.hidden = search.hidden = filters.hidden = true;
    } else {
      header.hidden = true;
    }
    tab.update(ui.tab, true);
    mode.update(currentMode(), true);
    mode.element.hidden ||= ui.tab === "albums" && !inAlbum;
    if (key !== drawn) {
      drawn = key;
      const songs = view.songs ?? [];
      fill(sort, "Sort", ui.tab === "playlist" ? [["", "Playlist"], ...sorts] : sorts, ui.tab === "playlist" ? ui.order : ui.sort);
      fill(genre, "Genre", [["", "All"], ...genresOf(songs).map((each) => [each, each])], ui.genre);
      const focused = content.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      header.replaceChildren();
      content.replaceChildren(...page());
      if (focused) {
        content.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
      }
    }
    markPlaying(content, view.path, view.elapsed);
  }

  function update(next) {
    view = next;
    draw();
  }

  /**
   * Plays from the library while the CD has the player or nothing plays.
   */
  function start() {
    actions.onPlayPaths(startQueue({ songs: view.songs ?? [], paths, last: view.last, mode: currentMode() }));
  }

  return { element: main, update, start };
}

