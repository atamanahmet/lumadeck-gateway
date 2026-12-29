import { libraryActions } from "./actions/library.js";
import { allowed } from "./access.js";
import * as deckApi from "./gateway/deck.js";
import * as libraryApi from "./gateway/library.js";
import * as music from "./gateway/music.js";
import * as player from "./gateway/player.js";
import * as screen from "./gateway/screen.js";
import * as gatewaySettings from "./gateway/settings.js";
import { createAddMusic } from "./components/add-music.js";
import { createNav } from "./components/nav.js";
import { createNotice } from "./components/notice.js";
import { createPlayerBar } from "./components/player-bar.js";
import { createRequest } from "./components/request.js";
import { createCoverAccent } from "./state/accent.js";
import { createAdmin } from "./state/admin.js";
import { createCatalog } from "./state/catalog.js";
import { createConnection } from "./state/connection.js";
import { createCoverLoader } from "./state/cover.js";
import { createCovers } from "./state/covers.js";
import { createNetwork } from "./state/network.js";
import * as playerState from "./state/player.js";
import { createPreferences } from "./state/preferences.js";
import * as screenState from "./state/screen.js";
import { createThumbnails } from "./state/thumbnails.js";
import { createDeck } from "./views/deck.js";
import { createDisc } from "./views/disc.js";
import { createGallery } from "./views/gallery.js";
import { createJoin } from "./views/join.js";
import { createLibrary } from "./views/library.js";
import { createPanel } from "./views/panel.js";
import { createSettings } from "./views/settings.js";

let session = null;
let playerModel = playerState.emptyPlayer;
let screenModel = screenState.emptyScreen;
let devices = null;
let linkStatus = "Connecting";
let shownPage = "";
let coverCount = 0;

const notice = createNotice();
const cover = createCoverLoader(player.cover, render);
const coverAccent = createCoverAccent();
const thumbnails = createThumbnails(screen.thumbnail, render);
const network = createNetwork(gatewaySettings, render);
const preferences = createPreferences();
const catalog = createCatalog({ songs: libraryApi.songs, playlist: libraryApi.playlist, albums: music.albums }, render);
const covers = createCovers(music.cover, () => {
  coverCount += 1;
  render();
});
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
  onPrevious: () => run(player.previous),
  onPlay: (track) => run(() => player.play(track ?? (playerModel.state?.source === "files" ? 1 : undefined))),
  onPause: () => run(player.pause),
  onNext: () => run(player.next),
  onStop: () => run(player.stop),
  onVolume: (level) => run(() => player.setVolume(level)),
  onShuffle: (enabled) => run(() => player.setShuffle(enabled)),
  onEject: () => run(player.eject),
  onRelease: (release) => run(() => player.selectRelease(release)),
});
const panel = createPanel({
  onMode: (mode) => run(() => screen.setMode(mode)),
});
const gallery = createGallery({
  onSelect: (name) => run(() => screen.select(name)),
  onRemove: (name) => run(() => screen.remove(name)),
  onUpload: screen.upload,
  attempt: notice.attempt,
});
const deck = createDeck({
  onPower: (action) => run(() => deckApi.power(action)),
  onRemove: (name) => admin.remove(name),
  attempt: notice.attempt,
});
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

const settings = createSettings({
  onPicture: setPicture,
  onCompression: (on) => notice.attempt(() => network.setCompression(on)),
  onPreference: (name, value) => {
    preferences.set(name, value);
    render();
  },
});
const addMusic = createAddMusic({
  api: { albums: music.albums, files: music.files, upload: music.upload },
  onDone: catalog.loadFolders,
  attempt: notice.attempt,
});
const actions = libraryActions({ run, catalog });
const library = createLibrary(actions, addMusic);
const bar = createPlayerBar({
  ...actions,
  onSeek: seek,
  onPlay: () => {
    const state = playerModel.state;
    if (shownPage === "library" && (state?.source !== "files" || state.status === "stopped")) {
      library.start();
    } else {
      actions.onResume();
    }
  },
});
const join = createJoin({ onAsk: (name) => notice.attempt(() => connection.ask(name)) });

const pages = { disc, library, panel, animations: gallery, settings, deck };
const nav = createNav([["disc", "Disc"], ["library", "Library"], ["panel", "Panel"], ["animations", "Animations"], ["settings", "Settings"], ["deck", "Deck"]]);

function render() {
  const role = session?.role;
  const can = (feature) => allowed(role, feature);
  const names = Object.keys(pages).filter(can);
  const wanted = location.hash.slice(1);
  const current = names.includes(wanted) ? wanted : "disc";

  nav.element.hidden = !session;
  nav.update({ current, names });
  for (const [name, page] of Object.entries(pages)) {
    page.element.hidden = !session || name !== current;
  }

  const playerView = playerState.describePlayer(playerModel);
  const screenView = screenState.describeScreen(screenModel);
  const playback = playerState.describePlayback(playerModel);
  const { songs, folders, playlist, version } = catalog.data();
  const playingSong = songs?.find((song) => song.path === playback.path);
  const viewNotice = { disc: playerView.notice, library: playerModel.up === false ? playerView.notice : playback.error, panel: screenView.notice, animations: screenView.notice, settings: "", deck: "" }[current];
  notice.update(linkStatus || (session ? viewNotice : ""));
  coverAccent(cover.source());
  disc.update({ ...playerView, song: playingSong?.title ?? "", cover: cover.source(), canEject: can("eject"), canPick: can("pickRelease") });
  if (current === "panel" || current === "animations") {
    thumbnails.sync(screenView.animations);
  } else {
    thumbnails.sync(null);
  }
  const animations = screenView.animations?.map((animation) => ({ ...animation, image: thumbnails.source(animation) })) ?? null;
  panel.update({ ...screenView, animations });
  gallery.update({ ...screenView, animations, canUpload: can("upload"), canRemove: can("removeAnimation") });
  deck.update({ can, devices, ownName: session?.name });
  if (current === "library") {
    covers.sync(folders?.filter((folder) => folder.cover) ?? null);
  }
  const coverOf = (folder) => {
    const found = folders?.find((each) => each.folder === folder && each.cover);
    return found ? covers.source(found) : "";
  };
  if (playback.path) {
    preferences.set("last", playback.path);
  }
  library.update({
    ...playback, songs, playlist, version, can, coverOf, coverCount,
    naming: preferences.values().albumNames, tapPlays: preferences.values().tapPlays,
    last: preferences.values().last,
  });
  const barView = playerState.describeBar(playerModel, songs, current === "library");
  bar.update({ ...barView, hidden: !session || current === "disc" || barView.hidden });
  settings.update({ ...screenView, can, preferences: preferences.values(), compression: network.compression() });

  const opened = session ? current : "";
  if (opened !== shownPage) {
    shownPage = opened;
    if (opened === "settings" && can("network")) {
      notice.attempt(network.load);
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

window.addEventListener("hashchange", () => {
  notice.clear();
  render();
});
document.body.append(request.element, nav.element, notice.element, disc.element, library.element, panel.element, gallery.element, settings.element, deck.element, bar.element, join.element);
join.element.hidden = true;
request.update(null);
render();
connection.start();
