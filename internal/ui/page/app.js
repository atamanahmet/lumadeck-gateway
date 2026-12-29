import { allowed } from "./access.js";
import * as deckApi from "./gateway/deck.js";
import * as player from "./gateway/player.js";
import * as screen from "./gateway/screen.js";
import { createNav } from "./components/nav.js";
import { createNotice } from "./components/notice.js";
import { createRequest } from "./components/request.js";
import { createCoverAccent } from "./state/accent.js";
import { createAdmin } from "./state/admin.js";
import { createConnection } from "./state/connection.js";
import { createCoverLoader } from "./state/cover.js";
import * as playerState from "./state/player.js";
import * as screenState from "./state/screen.js";
import { createThumbnails } from "./state/thumbnails.js";
import { createDeck } from "./views/deck.js";
import { createDisc } from "./views/disc.js";
import { createGallery } from "./views/gallery.js";
import { createJoin } from "./views/join.js";
import { createPanel } from "./views/panel.js";

let session = null;
let playerModel = playerState.emptyPlayer;
let screenModel = screenState.emptyScreen;
let devices = null;
let linkStatus = "Connecting";

const notice = createNotice();
const cover = createCoverLoader(player.cover, render);
const coverAccent = createCoverAccent();
const thumbnails = createThumbnails(screen.thumbnail, render);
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
  onPlay: (track) => run(() => player.play(track)),
  onPause: () => run(player.pause),
  onNext: () => run(player.next),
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
  onMusic: deckApi.uploadMusic,
  onRemove: (name) => admin.remove(name),
  attempt: notice.attempt,
});
const join = createJoin({ onAsk: (name) => notice.attempt(() => connection.ask(name)) });

const pages = { disc, panel, animations: gallery, deck };
const nav = createNav([["disc", "Disc"], ["panel", "Panel"], ["animations", "Animations"], ["deck", "Deck"]]);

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
  const viewNotice = { disc: playerView.notice, panel: screenView.notice, animations: screenView.notice, deck: "" }[current];
  notice.update(linkStatus || (session ? viewNotice : ""));
  coverAccent(cover.source());
  disc.update({ ...playerView, cover: cover.source(), canEject: can("eject"), canPick: can("pickRelease") });
  if (current === "panel" || current === "animations") {
    thumbnails.sync(screenView.animations);
  } else {
    thumbnails.sync(null);
  }
  const animations = screenView.animations?.map((animation) => ({ ...animation, image: thumbnails.source(animation) })) ?? null;
  panel.update({ ...screenView, animations });
  gallery.update({ ...screenView, animations, canUpload: can("upload"), canRemove: can("removeAnimation") });
  deck.update({ can, devices, ownName: session?.name });
}

function setPlayer(next) {
  playerModel = next;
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
  onPlayer: (event) => setPlayer(playerState.applyEvent(playerModel, event)),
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
document.body.append(request.element, nav.element, notice.element, disc.element, panel.element, gallery.element, deck.element, join.element);
join.element.hidden = true;
request.update(null);
render();
connection.start();
