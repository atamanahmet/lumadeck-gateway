import { libraryActions } from "./actions/library.js";
import { allowed } from "./access.js";
import * as deckApi from "./gateway/deck.js";
import * as libraryApi from "./gateway/library.js";
import * as music from "./gateway/music.js";
import * as player from "./gateway/player.js";
import * as screen from "./gateway/screen.js";
import * as gatewaySettings from "./gateway/settings.js";
import { createAddMusic } from "./components/add-music.js";
import { askKeepChanges, confirmAction } from "./components/dialog.js";
import { createLyricsButton } from "./components/lyrics-button.js";
import { releaseFocusAfterPointer } from "./components/release-focus.js";
import { createSpaceToggle } from "./components/space-toggle.js";
import { createWheel } from "./components/wheel.js";
import { openLyrics } from "./components/lyrics-view.js";
import { createNav } from "./components/nav.js";
import { createUploadIndicator } from "./components/upload-indicator.js";
import { createNotice } from "./components/notice.js";
import { createNowCard } from "./components/now-card.js";
import { createPlayer } from "./components/player.js";
import { element } from "./components/element.js";
import { createFullText } from "./components/full-text.js";
import { createRequest } from "./components/request.js";
import { createRowArt } from "./components/row-art.js";
import { createCoverAccent } from "./state/accent.js";
import { createAdmin } from "./state/admin.js";
import { createAlbumCovers, withChoices } from "./state/album-covers.js";
import { prepareAnimation } from "./state/animation-fit.js";
import { createCatalog } from "./state/catalog.js";
import { createConnection } from "./state/connection.js";
import { createCoverLoader } from "./state/cover.js";
import { cutPage, measure, toCover } from "./state/cover-image.js";
import { createBooklet } from "./state/booklet.js";
import { openBooklet } from "./components/booklet-reader.js";
import { openArtFinder } from "./components/art-finder.js";
import * as finder from "./gateway/art.js";
import { clearSavedImages } from "./state/saved-images.js";
import { createCoverThumbs } from "./state/cover-thumbs.js";
import { createCovers } from "./state/covers.js";
import { createFontStore } from "./state/font-store.js";
import { createFileBrowser } from "./state/file-browser.js";
import { createFonts } from "./state/fonts.js";
import { createLatest } from "./state/latest.js";
import { createVolumeCap } from "./state/volume-cap.js";
import { createVolumeRange } from "./state/volume-range.js";
import { folderOf, placeOf } from "./state/library.js";
import { createLyricsOffset } from "./state/lyrics-offset.js";
import { createNetwork } from "./state/network.js";
import * as playerState from "./state/player.js";
import { createPreferences } from "./state/preferences.js";
import { createServices } from "./state/services.js";
import { createStorage } from "./state/storage.js";
import { createUploadTypes } from "./state/upload-types.js";
import * as screenState from "./state/screen.js";
import { textProperties } from "./state/text-style.js";
import { createTheme } from "./state/theme.js";
import { createThumbnails } from "./state/thumbnails.js";
import { createDeck } from "./views/deck.js";
import { createDisc } from "./views/disc.js";
import { createDisplay } from "./views/display.js";
import { createJoin } from "./views/join.js";
import { createLibrary } from "./views/library.js";
import { createFilesView } from "./views/files.js";
import { createSettings } from "./views/settings.js";

let session = null;
let playerModel = playerState.emptyPlayer;
let screenModel = screenState.emptyScreen;
let devices = null;
let linkStatus = "Connecting";
let shownPage = "";
let coverCount = 0;

const root = document.documentElement;
const notice = createNotice();
const theme = createTheme({ paint: globalThis.paintTheme, onChange: render });
const fonts = createFonts({ store: createFontStore(), use: useFont, onChange: render });
const cover = createCoverLoader(player.cover, render);
const coverAccent = createCoverAccent();
const thumbnails = createThumbnails(screen.thumbnail, render);
const network = createNetwork(gatewaySettings, render);
const preferences = createPreferences();
const volumeRange = createVolumeRange(player.volumeRange, render);
const storage = createStorage(deckApi.storage, render);
const services = createServices(deckApi, render);
const files = createFileBrowser(libraryApi, render);
const uploadTypes = createUploadTypes(gatewaySettings, render);
const lyricsOffset = createLyricsOffset(gatewaySettings, preferences, render);
const catalog = createCatalog({ songs: libraryApi.songs, playlist: libraryApi.playlist, albums: music.albums }, render);
const covers = createCovers(music.cover, () => {
  coverCount += 1;
  render();
});
const coverThumbs = createCoverThumbs(music.cover);
const request = createRequest({
  onAccept: (number, role) => admin.accept(number, role),
  onReject: (number) => admin.reject(number),
});
const admin = createAdmin({
  onRequest: request.update,
  onDevices: (list) => {
    devices = list;
    render();
  },
  attempt: notice.attempt,
});

/**
 * Runs a command, and shows the real state again when it fails.
 */
function run(command) {
  notice.attempt(async () => {
    try {
      await command();
    } catch (error) {
      render();
      throw error;
    }
  });
}

const disc = createDisc({
  onPlay: (track) => run(() => player.play(track)),
  onRelease: (release) => run(() => player.selectRelease(release)),
});
const display = createDisplay({
  onMode: (mode) => run(() => screen.setMode(mode)),
  onSelect: (name) => run(() => screen.select(name)),
  onRemove: (name) => run(() => screen.remove(name)),
  onUpload: async (file, report) => screen.upload(file.name, await prepareAnimation(file, report), report),
  onPicture: setPicture,
  attempt: notice.attempt,
});
const deck = createDeck({
  onPower: (action) => run(() => deckApi.power(action)),
  onRemove: (name) => admin.remove(name),
  onService: (name, action) => run(() => services.command(name, action)),
  onTab: render,
  attempt: notice.attempt,
}, { files: createFilesView(files) });
/**
 * Moves the sliders at once, and moves them back when the screen refuses.
 */
function setPicture(picture) {
  const before = screenModel.screen?.picture;
  screenModel = screenState.withPicture(screenModel, picture);
  render();
  notice.attempt(async () => {
    try {
      await screen.setPicture(picture);
    } catch (error) {
      screenModel = screenState.withPicture(screenModel, before);
      if (error.code === "unknown_command") {
        screenModel = screenState.withoutPicture(screenModel);
      }
      render();
      throw error;
    }
  });
}

/**
 * Moves the seek bar at once, and shows the real position when the player
 * refuses.
 */
function seek(position) {
  playerModel = playerState.withSeek(playerModel, position);
  render();
  notice.attempt(async () => {
    try {
      await player.seek(position);
    } catch (error) {
      playerModel = playerState.withoutSeek(playerModel);
      render();
      throw error;
    }
  });
}

const volume = createLatest((level) => notice.attempt(async () => {
  await player.setVolume(level);
  playerModel = playerState.withVolume(playerModel, level);
}), render);

const volumeCap = createVolumeCap({
  current: () => playerModel.state?.volume_max ?? null,
  send: (max) => notice.attempt(async () => {
    const state = await player.volumeMax(max);
    setPlayer(playerState.applyEvent(playerModel, { event: "state", data: state }));
  }),
  confirm: (max) => confirmAction({ title: "Raise maximum volume?", text: `Allow volume up to ${max}? It can get much louder.`, action: "Allow" }),
  onChange: render,
});

/**
 * Moves the volume bar at once, and sends the level when the player is free.
 */
function setVolume(level) {
  volume.set(level);
  render();
}

async function saveVolumeRange() {
  const { min_db, max_db } = volumeRange.view().range;
  const text = `Quietest ${min_db} dB, loudest ${max_db} dB. Are you sure?`;
  if (await confirmAction({ title: "Save volume range?", text, action: "Save", tone: "primary" })) {
    volumeRange.save();
  }
}

let askingRange = false;

/**
 * Asks about an unsaved volume range after its tab was left. Escape goes back.
 */
async function askAboutVolumeRange() {
  askingRange = true;
  const choice = await askKeepChanges({ title: "Volume range changed", text: "You changed it and did not save. Save it?" });
  askingRange = false;
  if (choice === "save") {
    volumeRange.save();
  } else if (choice === "revert") {
    volumeRange.revert();
  } else {
    preferences.set("settingsTab", "advanced");
    location.hash = "settings";
    render();
  }
}

const settings = createSettings({
  onVolumeRange: volumeRange.set,
  onVolumeMax: volumeCap.request,
  onVolumeRangeReset: volumeRange.reset,
  onVolumeRangeSave: saveVolumeRange,
  onPicture: setPicture,
  onClearSaved: () => notice.attempt(async () => {
    await clearSavedImages();
    location.reload();
  }),
  onUploadTypes: uploadTypes.set,
  onLyricsOffset: lyricsOffset.set,
  onLyricsReset: lyricsOffset.reset,
  onLyricsDefault: lyricsOffset.setDefault,
  onCompression: (on) => notice.attempt(() => network.setCompression(on)),
  onPreference: (name, value) => {
    preferences.set(name, value);
    render();
  },
}, { theme, fonts });
/**
 * Remembers on this device where the title of one album comes from.
 */
function setTitle(folder, from) {
  preferences.set("albumTitles", { ...preferences.values().albumTitles, [folder]: from });
  render();
}

/**
 * A failure on the open library page is seen at once.
 */
function showUploadState(state) {
  uploadIndicator.update(state);
  if (state?.failed) {
    render();
  }
}

const addMusic = createAddMusic({
  api: { albums: music.albums, files: music.files, upload: music.upload, songs: async () => {
    if (!catalog.data().songs) {
      await catalog.reload();
    }
    return catalog.data().songs ?? [];
  } },
  loadTypes: uploadTypes.load,
  onNamed: (folder) => setTitle(folder, "folder"),
  onDone: catalog.loadFolders,
  onUpload: showUploadState,
  attempt: notice.attempt,
});
const actions = libraryActions({ run, catalog, onTitle: setTitle });
const albumCovers = createAlbumCovers({
  files: music.files,
  upload: music.upload,
  erase: libraryApi.remove,
  read: music.coverBlob,
  thumb: coverThumbs.request,
  shrink: toCover,
  choices: () => preferences.values().coverChoice,
  choose: (folder, choice) => {
    const { [folder]: before, ...others } = preferences.values().coverChoice;
    preferences.set("coverChoice", choice ? { ...others, [folder]: choice } : others);
  },
  onAdded: catalog.loadFolders,
  onChange: () => {
    coverCount += 1;
    render();
  },
});
const booklet = createBooklet({
  files: music.files,
  upload: music.upload,
  erase: libraryApi.remove,
  read: music.cover,
  measure,
  cut: cutPage,
});
const library = createLibrary(actions, addMusic, {
  onBooklet: ({ canFind, query, ...album }) => openBooklet({ booklet, ...album,
    onFind: canFind ? (onSaved) => openArtFinder({ finder, folder: album.folder, kind: "booklet", query, onSaved }) : null }),
  onFindCover: ({ folder, query }) => openArtFinder({ finder, folder, kind: "cover", query, onSaved: () => notice.attempt(async () => {
    await catalog.loadFolders();
    await albumCovers.load(folder);
  }) }),
  rowArt: createRowArt(coverThumbs),
  albumCovers: {
    view: albumCovers.view,
    open: (folder) => notice.attempt(() => albumCovers.load(folder)),
    pick: albumCovers.pick,
    add: (folder, file) => notice.attempt(() => albumCovers.add(folder, file)),
    replace: (folder, file) => notice.attempt(() => albumCovers.replace(folder, file)),
    remove: (folder, name) => notice.attempt(() => albumCovers.remove(folder, name)),
    promote: (folder, name) => notice.attempt(() => albumCovers.promote(folder, name)),
  },
  onTab: render,
  onAlbumView: (value) => {
    preferences.set("albumView", value);
    render();
  },
  onPlayed: (from) => preferences.set("playedFrom", from),
});
let lyrics = null;

function showLyrics() {
  lyrics = openLyrics({
    load: player.lyrics,
    shift: player.lyricsShift,
    onSeek: seek,
    onOffset: lyricsOffset.set,
    onClose: () => (lyrics = null),
  });
  render();
  lyricsOffset.load();
}

const cardLyrics = createLyricsButton(showLyrics);
const phoneLyrics = createLyricsButton(showLyrics);
const controls = createPlayer({
  ...actions,
  onSeek: seek,
  onVolume: setVolume,
  onVolumeMax: volumeCap.request,
  onOpen: showPlaying,
  onEject: () => run(player.eject),
  onPlay: () => {
    const state = playerModel.state;
    if (shownPage === "disc") {
      run(() => player.play(state?.source === "files" ? 1 : undefined));
    } else if (shownPage === "library" && (state?.source !== "files" || state.status === "stopped")) {
      library.start();
    } else {
      actions.onResume();
    }
  },
}, phoneLyrics);
const join = createJoin({ onAsk: (name) => notice.attempt(() => connection.ask(name)) });

const pages = { disc, library, display, settings, deck };
const nav = createNav([["disc", "Disc"], ["library", "Library"], ["display", "Display"], ["settings", "Settings"], ["deck", "Deck"]],
  { onTheme: theme.toggle });
const uploadIndicator = createUploadIndicator(nav.link("library"), { onOpen: () => library.showUpload() });
const nowCard = createNowCard({ onOpen: showPlaying });
const dock = element("div", "dock", nowCard.element, cardLyrics, controls.element);

/**
 * Goes to the CD, or to the list of the playing file.
 */
function showPlaying() {
  const { path } = playerState.describePlayback(playerModel);
  location.hash = path ? "library" : "disc";
  render();
  if (path) {
    library.reveal(placeOf(path, preferences.values().playedFrom));
  }
}

/**
 * Uses an uploaded font for headings or text, or the system font for null.
 */
function useFont(role, family) {
  if (family) {
    const fallback = role === "heading" ? "--font-system-serif" : "--font-system";
    root.style.setProperty(`--font-${role}`, `"${family}", var(${fallback})`);
  } else {
    root.style.removeProperty(`--font-${role}`);
  }
}

function render() {
  root.dataset.bar = preferences.values().barSize;
  for (const [name, value] of textProperties(preferences.values())) {
    root.style.setProperty(name, value);
  }
  const role = session?.role;
  const can = (feature) => allowed(role, feature);
  const names = Object.keys(pages).filter(can);
  const wanted = location.hash.slice(1);
  const current = names.includes(wanted) ? wanted : "disc";

  nav.element.hidden = !session;
  nav.update({ current, names, mode: theme.mode() });
  for (const [name, page] of Object.entries(pages)) {
    page.element.hidden = !session || name !== current;
  }

  const playerView = playerState.describePlayer(playerModel);
  const screenView = screenState.describeScreen(screenModel);
  const playback = playerState.describePlayback(playerModel);
  const { songs, folders, playlist, version } = catalog.data();
  const playingSong = songs?.find((song) => song.path === playback.path);
  const viewNotice = { disc: playerView.notice, library: playerModel.up === false ? playerView.notice : playback.error, display: screenView.notice, settings: "", deck: "" }[current];
  notice.update(linkStatus || (session ? viewNotice : ""));
  coverAccent(cover.source(), theme.fromCover());
  disc.update({ ...playerView, song: playingSong?.title ?? "", cover: cover.source(), canPick: can("pickRelease") });
  if (current === "display") {
    thumbnails.sync(screenView.animations);
  } else {
    thumbnails.sync(null);
  }
  const animations = screenView.animations?.map((animation) => ({ ...animation, image: thumbnails.source(animation) })) ?? null;
  display.update({ ...screenView, animations, can, canUpload: can("upload"), canRemove: can("removeAnimation") });
  const deckTab = deck.update({ can, devices, ownName: session?.name, storage: storage.view(preferences.values().storageUnit), services: services.view(), files: files.view() });
  files.watch(Boolean(session) && current === "deck" && deckTab === "files");
  services.watch(Boolean(session) && current === "deck" && deckTab === "status" && !document.hidden);
  const shownFolders = withChoices(folders, preferences.values().coverChoice);
  if (current === "library") {
    uploadIndicator.seen();
    const withCover = shownFolders?.filter((folder) => folder.cover);
    covers.sync(library.showsAlbums() ? (withCover ?? null) : null);
    const playingCover = playback.path ? withCover?.find((each) => each.folder === folderOf(playback.path)) : null;
    if (playingCover && !library.showsAlbums()) {
      covers.want(playingCover);
    }
  }
  if (folders) {
    const saved = shownFolders.filter((folder) => folder.cover);
    covers.keep(saved);
    coverThumbs.keep(saved);
  }
  const coverItem = (folder) => shownFolders?.find((each) => each.folder === folder && each.cover);
  const coverOf = (folder) => (coverItem(folder) ? covers.source(coverItem(folder)) : "");
  const coverLoading = (folder) => Boolean(coverItem(folder)) && covers.pending(coverItem(folder));
  if (playback.path) {
    preferences.set("last", playback.path);
  }
  library.update({
    ...playback, songs, playlist, version, can, coverOf, coverLoading, coverItem, coverCount,
    naming: preferences.values().albumNames, titles: preferences.values().albumTitles, tapPlays: preferences.values().tapPlays, albumView: preferences.values().albumView,
    last: preferences.values().last,
  });
  const controlsView = playerState.describeControls(playerModel, songs, current);
  dock.hidden = !session || controlsView.hidden;
  const { volumeIcon: style, customIcon: custom } = preferences.values();
  controls.update({ ...controlsView, volume: volume.value() ?? controlsView.volume,
    volumeMax: playerModel.state?.volume_max ?? null, marker: volumeCap.value(), canCap: can("volumeMax"), markStyle: preferences.values().capMarker, canEject: current === "disc" && can("eject"), volumeIcon: { style, custom } });
  cardLyrics.hidden = phoneLyrics.hidden = !controlsView.path;
  lyrics?.update({ offsetMs: lyricsOffset.view().ms, canShift: can("lyricsShift"), path: playback.path, title: playingSong?.title ?? "", position: playback.elapsed,
    counting: playerModel.state?.status === "playing",
    canSeek: can("seek") && ["playing", "paused"].includes(playerModel.state?.status) });
  nowCard.update(playerState.describeNow(playerModel, songs));
  settings.update({ ...screenView, can, preferences: preferences.values(), compression: network.compression(), volumeRange: volumeRange.view(), uploadTypes: uploadTypes.view(), maxVolume: volumeCap.value(), lyrics: lyricsOffset.view() });
  addMusic.setTypes(uploadTypes.view().types);

  const editingRange = current === "settings" && preferences.values().settingsTab === "advanced";
  if (session && !editingRange && !askingRange && volumeRange.view().dirty) {
    askAboutVolumeRange();
  }

  const opened = session ? current : "";
  if (opened !== shownPage) {
    shownPage = opened;
    if (opened === "settings" && can("volumeRange")) {
      volumeRange.load();
    }
    if ((opened === "library" && can("addMusic")) || (opened === "settings" && can("uploadTypes"))) {
      uploadTypes.load();
    }
    if (opened === "settings") {
      lyricsOffset.load();
    }
    if (opened === "settings" && can("network")) {
      notice.attempt(network.load);
    }
    if (opened === "deck" && can("deck")) {
      notice.attempt(storage.load);
    }
  }
}

/**
 * Loads the library again, and says why when that fails.
 */
function loadLibrary() {
  notice.attempt(catalog.reload);
}

function setPlayer(next) {
  const started = next.up && !playerModel.up;
  playerModel = next;
  if (started) {
    loadLibrary();
  }
  cover.load(playerModel.disc);
  render();
}

const connection = createConnection({
  onJoined: (joined) => {
    session = joined;
    join.element.hidden = true;
    if (allowed(session.role, "requests")) {
      admin.start();
    }
    render();
  },
  onUnpaired: () => {
    session = null;
    join.element.hidden = false;
    admin.stop();
    screenModel = screenState.emptyScreen;
    setPlayer(playerState.emptyPlayer);
  },
  onPlayer: (event) => {
    if (event.event === "library") {
      notice.attempt(() => catalog.apply(event.data));
    }
    setPlayer(playerState.applyEvent(playerModel, event));
  },
  onLive: () => playerModel.up && loadLibrary(),
  onScreen: (event) => {
    screenModel = screenState.applyEvent(screenModel, event);
    render();
  },
  onLink: (link) => {
    screenModel = screenState.applyLink(screenModel, link.screen === "up");
    setPlayer(playerState.applyLink(playerModel, link.player === "up"));
  },
  onStatus: (text) => {
    linkStatus = text;
    render();
  },
  onWaiting: join.update,
});

window.addEventListener("beforeunload", (event) => {
  if (volumeRange.view().dirty) {
    event.preventDefault();
  }
});
window.addEventListener("hashchange", () => {
  notice.clear();
  render();
});
document.addEventListener("visibilitychange", render);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", theme.systemChanged);
createFullText();
releaseFocusAfterPointer(dock);
createSpaceToggle({ status: () => playerModel.state?.status, onPause: actions.onPause, onResume: actions.onResume });
createWheel(controls.volumeBar, () => preferences.values().wheelVolume !== "off");
document.body.append(nav.element, notice.element, request.element, disc.element, library.element, display.element, settings.element, deck.element, dock, join.element);
notice.attempt(fonts.load).then(() => root.classList.remove("fonts-wait"));
join.element.hidden = true;
request.update(null);
render();
connection.start();
