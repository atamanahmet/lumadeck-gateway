import { send } from "./api.js";
import { attempt } from "./notice.js";

const element = (id) => document.getElementById(id);
const volume = element("volume");
const cover = element("cover");

const driveText = {
  no_disc: "No disc",
  reading: "Reading the disc",
  lost: "The drive is gone",
  not_answering: "The drive does not answer, plug it in again",
};
const statusText = { stopped: "Stopped", loading: "Loading", playing: "Playing", paused: "Paused" };

let state = null;
let disc = null;
let coverKey = "";
let dragging = false;

export function playerEvent({ event, data }) {
  if (event === "state") {
    state = data;
  } else if (event === "position" && state) {
    state = { ...state, ...data };
  } else if (event === "disc") {
    disc = data;
    loadCover();
  }
  render();
}

export function resetPlayer() {
  state = null;
  disc = null;
  loadCover();
  render();
}

/**
 * Writes only on change, so a screen reader does not repeat itself.
 */
function write(id, text) {
  if (element(id).textContent !== text) {
    element(id).textContent = text;
  }
}

function clock(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function render() {
  const current = disc && state && disc.disc_id === state.disc_id ? disc : null;
  const track = current?.tracks.find((each) => each.number === state.track);
  write("title", track?.title ?? "Nothing playing");
  write("artist", track?.artist ?? current?.album?.artist ?? "");
  write("album", current?.album?.title ?? "");
  const position = track ? `, track ${track.number} of ${current.tracks.length}` : "";
  write("status", state ? state.error?.message ?? driveText[state.drive] ?? statusText[state.status] + position : "");
  write("time", track ? `${clock(state.position_ms)} of ${clock(track.length_ms)}` : "");
  const active = state?.status === "playing" || state?.status === "loading";
  write("play", active ? "Pause" : "Play");
  element("shuffle").setAttribute("aria-pressed", String(state?.shuffle ?? false));
  if (state && !dragging) {
    volume.value = state.volume;
  }
}

/**
 * Fetches the cover once per disc and release.
 */
async function loadCover() {
  const key = disc?.has_cover ? `${disc.disc_id} ${disc.album?.release}` : "";
  if (key === coverKey) {
    return;
  }
  coverKey = key;
  cover.hidden = true;
  if (!key) {
    return;
  }
  try {
    const { mime, data } = await send("player", "disc.cover");
    if (key === coverKey) {
      cover.src = `data:${mime};base64,${data}`;
      cover.hidden = false;
    }
  } catch {
    coverKey = "";
  }
}

function command(cmd, args) {
  attempt(async () => {
    try {
      await send("player", cmd, args);
    } catch (error) {
      render();
      throw error;
    }
  });
}

element("previous").addEventListener("click", () => command("player.prev"));
element("next").addEventListener("click", () => command("player.next"));
element("play").addEventListener("click", () =>
  command(element("play").textContent === "Pause" ? "player.pause" : "player.play"));
element("shuffle").addEventListener("click", () => command("player.shuffle", { enabled: !state?.shuffle }));
element("eject").addEventListener("click", () => command("drive.eject"));
volume.addEventListener("input", () => {
  dragging = true;
});
for (const end of ["pointerup", "pointercancel", "blur"]) {
  volume.addEventListener(end, () => {
    dragging = false;
  });
}
volume.addEventListener("change", () => {
  dragging = false;
  command("player.volume", { level: Number(volume.value) });
});
