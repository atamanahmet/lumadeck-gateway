import { albumArt, albumCard } from "../components/albums.js";
import { createButton } from "../components/button.js";
import { createCard, createPage } from "../components/card.js";
import { createChoice } from "../components/choice.js";
import { coverPicker } from "../components/cover-picker.js";
import { askAlbumName, confirmAction } from "../components/dialog.js";
import { element } from "../components/element.js";
import { cuttable, focusWhenCut } from "../components/full-text.js";
import { markPlaying, songRow } from "../components/songs.js";
import { albumTag, albumsOf, folderOf, genresOf, queueFrom, shown, songsUnder, startQueue } from "../state/library.js";
import { folderName } from "../state/upload-plan.js";

const tabs = [["albums", "Albums"], ["songs", "Songs"], ["playlist", "Playlist"]];
const modes = [["list", "Whole list"], ["song", "This song only"]];
const views = [["grid", "Grid view"], ["list", "List view"]];
const sorts = [["title", "Title"], ["artist", "Artist"], ["album", "Album"], ["year", "Year"], ["plays", "Most played"], ["added", "Added"]];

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

export function createLibrary(actions, addMusic, { rowArt, albumCovers, onBooklet, onFindCover, onTab, onAlbumView, onPlayed }) {
  const ui = { tab: "albums", open: null, adding: false, edit: false, search: "", genre: "", sort: "title", order: "", mode: null };
  let view = null;
  let drawn = "";
  let paths = [];

  const change = (values) => {
    Object.assign(ui, values);
    draw();
  };
  const button = (label, onClick, { name = "", icon, iconOnly = false } = {}) => {
    const node = createButton({ label: iconOnly ? "" : label, name, icon, onClick });
    if (iconOnly) {
      node.setAttribute("aria-label", label);
      node.title = label;
    }
    node.dataset.key = label;
    return node;
  };

  const add = button("Add music", () => change({ adding: !ui.adding }), { icon: "plus" });
  const back = button("Back to the library", () => change({ adding: false }), { icon: "back" });
  const tab = createChoice({ name: "library-tab", label: "Library view", options: tabs,
    onPick: (value) => {
      change({ tab: value, open: null, edit: false });
      onTab();
    } });
  const search = element("input", "search");
  search.type = "search";
  search.placeholder = "Search";
  search.setAttribute("aria-label", "Search");
  search.addEventListener("input", () => change({ search: search.value }));
  const sort = select("Sort", (value) => change(ui.tab === "playlist" ? { order: value } : { sort: value }));
  const genre = select("Genre", (value) => change({ genre: value }));
  const viewButtons = views.map(([value, label]) => {
    const node = createButton({ icon: value, onClick: () => onAlbumView(value) });
    node.setAttribute("aria-label", label);
    node.title = label;
    return [value, node];
  });
  const layout = element("div", "view-pick", ...viewButtons.map(([, node]) => node));
  const filters = element("div", "filters", sort, genre, layout);
  const mode = createChoice({ name: "library-mode", label: "A tap on a song plays", options: modes,
    onPick: (value) => change({ mode: value }) });
  const header = element("div", "album-header");
  const playSlot = element("div", "stack");
  const editSlot = element("div", "stack");
  const content = element("div", "library-content");
  const browse = createCard("library-browse", tab.element, search, filters);
  const pick = createCard("library-pick", header, element("div", "pick-actions", playSlot, editSlot), mode.element);
  const list = createCard("library-list", content);
  const planCard = createCard("library-plan", addMusic.plan);
  const playing = createCard("library-playing");
  let shownPlaying = "";
  const main = createPage("library",
    [createCard("library-add", add, back, addMusic.controls), browse, playing, pick], [list, planCard]);

  const currentMode = () => ui.mode ?? view.tapPlays;
  /**
   * Plays the queue and remembers the list it was started from.
   */
  function send(queue) {
    onPlayed({ tab: ui.tab, open: ui.open, paths: queue });
    actions.onPlayPaths(queue);
  }

  const play = (path) => send(queueFrom(paths, path, currentMode()));

  function rows(songs, { numbered, remove, art = false }) {
    paths = songs.map((song) => song.path);
    return element("ul", "song-list", ...songs.map((song, index) => {
      const list = [];
      if (ui.edit && remove) {
        list.push(remove);
      } else if (view.can("addToPlaylist") && ui.tab !== "playlist") {
        list.push({ icon: "plus", name: "Add to playlist", onClick: () => actions.onAdd([song.path]) });
      }
      return songRow(song, {
        number: numbered ? (numbered === "position" ? index + 1 : (song.number ?? "")) : "",
        art: art ? rowArt.create(view.coverItem(folderOf(song.path))) : null,
        onPlay: () => play(song.path),
        actions: list.map((action) => ({ ...action, onClick: () => action.onClick(song) })),
      });
    }));
  }

  /**
   * Runs action only when the user confirms the question.
   */
  async function ask(question, action) {
    if (await confirmAction(question)) {
      action();
    }
  }

  const deleteSong = {
    label: "Delete",
    name: "Delete",
    tone: "danger",
    onClick: (song) => ask({ title: "Delete song?", text: `"${song.title}" is deleted from the deck. This cannot be undone.`, action: "Delete" },
      () => actions.onDelete(song.path)),
  };
  const removeEntry = {
    label: "Remove",
    name: "Remove",
    tone: "danger",
    onClick: (song) => ask({ title: "Remove from playlist?", text: `"${song.title}" stays in the library.`, action: "Remove" },
      () => actions.onRemove(song.path)),
  };

  function editButton(feature) {
    return view.can(feature) ? [button(ui.edit ? "Done" : "Edit", () => change({ edit: !ui.edit }), { icon: ui.edit ? "check" : "edit" })] : [];
  }

  const playAll = () => button("Play all", () => send(queueFrom(paths, paths[0], "list")), { name: "primary", icon: "play" });

  function deleteFolder(album) {
    const songs = songsUnder(view.songs, album.folder);
    const text = `"${album.folder}": ${songs} songs, with those in subfolders, ` +
      "and every other file in it are deleted. This cannot be undone.";
    ask({ title: "Delete folder?", text, action: "Delete folder" }, () => {
      actions.onDelete(album.folder);
      change({ open: null, edit: false });
    });
  }

  async function nameAlbum(album) {
    const current = album.folder.slice(album.folder.lastIndexOf("/") + 1);
    const canRename = view.can("renameFolder");
    const wanted = await askAlbumName({ tag: albumTag(album.songs), name: current,
      from: view.titles[album.folder] ?? view.naming, canRename });
    if (!wanted) {
      return;
    }
    if (wanted.from === "folder" && canRename && wanted.name.trim() && folderName(wanted.name) !== current) {
      actions.onRename(album.folder, folderName(wanted.name));
      change({ open: null, edit: false });
    } else {
      actions.onTitle(album.folder, wanted.from);
    }
  }

  /**
   * The words to search the archives with.
   */
  const searchWords = ({ artist, title }) => [artist === "Various artists" ? "" : artist, title].filter(Boolean).join(" ");

  /**
   * The covers of the open album. Only a top folder takes new files.
   */
  function covers(album) {
    const canAdd = !album.folder.includes("/");
    return coverPicker(albumCovers.view(album.folder), {
      onPick: (name) => albumCovers.pick(album.folder, name),
      onFind: canAdd && view.can("findArt") ? () => onFindCover({ folder: album.folder, query: searchWords(album) }) : null,
      onAdd: canAdd ? (file) => albumCovers.add(album.folder, file) : null,
      onReplace: canAdd && view.can("changeCover") ? (file) => albumCovers.replace(album.folder, file) : null,
      onPromote: canAdd && view.can("changeCover") ? (name) => albumCovers.promote(album.folder, name) : null,
      onDelete: view.can("deleteMusic")
        ? (name) => ask({ title: "Delete cover?", text: `${name} is deleted from the deck. This cannot be undone.`, action: "Delete" },
          () => albumCovers.remove(album.folder, name))
        : null,
    });
  }

  /**
   * Turns the edit tools of an album on or off.
   */
  function editAlbum(folder) {
    change({ edit: !ui.edit });
    if (ui.edit && folder) {
      albumCovers.open(folder);
    }
  }

  function albumPage(album) {
    const details = [album.artist, album.year, album.songs.length === 1 ? "1 song" : `${album.songs.length} songs`];
    const name = cuttable(element("h1", "album-name", album.title));
    focusWhenCut(name);
    const head = element("div", "album-head", albumArt(album, view.coverOf(album.folder), view.coverLoading(album.folder)),
      element("div", "", name, element("p", "", details.filter(Boolean).join(", "))));
    const tools = [];
    if (view.can("addMusic")) {
      const label = ui.edit ? "Done editing" : "Edit";
      const edit = button(label, () => editAlbum(album.folder), { name: ui.edit ? "selected" : "", icon: "edit", iconOnly: true });
      edit.dataset.key = "Edit";
      tools.push(edit);
    }
    if (view.can("addMusic") && album.folder && !album.folder.includes("/")) {
      tools.push(button("Booklet", () => onBooklet({ folder: album.folder, title: album.title,
        canAdd: true, canDelete: view.can("deleteMusic"), canFind: view.can("findArt"), query: searchWords(album) }), { icon: "book", iconOnly: true }));
    }
    if (view.can("addToPlaylist")) {
      tools.push(button("Add folder to playlist", () => actions.onAdd(album.songs.map((song) => song.path)), { icon: "playlist", iconOnly: true }));
    }
    const top = element("div", "album-top",
      button("All albums", () => change({ open: null, edit: false }), { icon: "layers" }), element("div", "album-tools", ...tools));
    const list = [rows(album.songs, { numbered: "tag", remove: view.can("deleteMusic") ? deleteSong : null })];
    const edit = [];
    if (ui.edit && album.folder) {
      edit.push(button("Album name", () => nameAlbum(album), { icon: "edit" }));
      edit.push(covers(album));
      if (view.can("deleteMusic")) {
        list.push(button("Delete folder", () => deleteFolder(album), { name: "danger album-delete" }));
      }
    }
    return { head: [top, head], play: [playAll()], edit, list };
  }

  function grid(albums) {
    const list = shown(albums, ui);
    paths = list.flatMap((album) => album.songs.map((song) => song.path));
    return [element("ul", view.albumView === "list" ? "album-list" : "album-grid", ...list.map((album) =>
      albumCard(album, { source: view.coverOf(album.folder), loading: view.coverLoading(album.folder) }, () => change({ open: album.folder, edit: false }))))];
  }

  function playlistPage() {
    const known = new Map(view.songs.map((song) => [song.path, song]));
    const songs = shown(view.playlist.map((path) => known.get(path)).filter(Boolean), { ...ui, sort: ui.order });
    const list = rows(songs, { numbered: "position", remove: removeEntry, art: true });
    return { play: [playAll()], edit: editButton("removeFromPlaylist"), list: [list] };
  }

  /**
   * The nodes of the open tab: album header, play buttons, edit tools and list.
   */
  function page() {
    if (!view.songs) {
      paths = [];
      return { list: [element("p", "", "Loading")] };
    }
    if (ui.tab === "songs") {
      return { edit: editButton("deleteMusic"), list: [rows(shown(view.songs, ui), { numbered: false, remove: deleteSong, art: true })] };
    }
    if (ui.tab === "playlist") {
      return playlistPage();
    }
    const albums = albumsOf(view.songs, view.naming, view.titles);
    const open = albums.find((album) => album.folder === ui.open);
    return open ? albumPage(open) : { list: grid(albums) };
  }

  /**
   * The album of the playing file, beside the list of all songs.
   */
  function showPlaying(adding) {
    const folder = ui.tab === "songs" && !adding && view.path ? folderOf(view.path) : null;
    const songs = folder === null ? [] : (view.songs ?? []).filter((song) => folderOf(song.path) === folder);
    const [album] = albumsOf(songs, view.naming, view.titles);
    playing.hidden = !album;
    if (!album) {
      return;
    }
    const source = view.coverOf(folder);
    const loading = view.coverLoading(folder);
    const key = [folder, album.title, album.artist, source, loading].join("\n");
    if (key !== shownPlaying) {
      shownPlaying = key;
      const open = element("button", "playing-open", albumArt(album, source, loading),
        element("span", "playing-title", album.title), element("span", "playing-artist", album.artist ?? ""));
      open.type = "button";
      open.dataset.key = "Open playing album";
      open.setAttribute("aria-label", `Open the album ${album.title}`);
      open.addEventListener("click", () => {
        change({ tab: "albums", open: folder, edit: false });
        onTab();
      });
      playing.replaceChildren(open);
    }
  }

  /**
   * Builds the page again only on change, and keeps the focus on the same button.
   */
  function draw() {
    const inAlbum = ui.tab === "albums" && ui.open !== null;
    const key = JSON.stringify([ui, view.version, view.coverCount, view.naming, view.albumView, view.titles, view.can("deleteMusic"), view.can("addToPlaylist"), view.can("addMusic")]);
    const adding = ui.adding && view.can("addMusic");
    add.hidden = !view.can("addMusic") || adding;
    back.hidden = addMusic.controls.hidden = planCard.hidden = !adding;
    add.parentElement.hidden = !view.can("addMusic");
    browse.hidden = adding || inAlbum;
    list.hidden = adding;
    tab.update(ui.tab, true);
    mode.update(currentMode(), true);
    if (key !== drawn) {
      drawn = key;
      const songs = view.songs ?? [];
      const albumSort = ui.sort === "album" ? "title" : ui.sort;
      const [options, chosen] = {
        albums: [sorts.filter(([value]) => value !== "album"), albumSort],
        songs: [sorts, ui.sort],
        playlist: [[["", "Playlist"], ...sorts], ui.order],
      }[ui.tab];
      fill(sort, "Sort", options, chosen);
      for (const [value, node] of viewButtons) {
        node.classList.toggle("selected", value === view.albumView);
        node.setAttribute("aria-pressed", String(value === view.albumView));
      }
      layout.hidden = ui.tab !== "albums";
      fill(genre, "Genre", [["", "All"], ...genresOf(songs).map((each) => [each, each])], ui.genre);
      const focused = main.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      rowArt.clear();
      const next = page();
      header.replaceChildren(...(next.head ?? []));
      playSlot.replaceChildren(...(next.play ?? []));
      editSlot.replaceChildren(...(next.edit ?? []));
      content.replaceChildren(...next.list);
      if (focused) {
        main.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
      }
    }
    pick.hidden = adding || (ui.tab === "albums" && !inAlbum);
    showPlaying(adding);
    markPlaying(content, view.path);
  }

  function update(next) {
    view = next;
    draw();
  }

  /**
   * Plays from the library while the CD has the player or nothing plays.
   */
  function start() {
    send(startQueue({ songs: view.songs ?? [], paths, last: view.last, mode: currentMode() }));
  }

  /**
   * Opens a list without filters and scrolls to the playing song.
   */
  function reveal(place) {
    change({ ...place, search: "", genre: "", adding: false, edit: false });
    search.value = "";
    onTab();
    content.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }

  const showUpload = () => change({ adding: true });

  return { element: main, update, start, reveal, showUpload, showsAlbums: () => ui.tab === "albums" };
}
