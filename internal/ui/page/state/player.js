import { clock } from "./clock.js";

const driveText = {
  no_disc: "No disc",
  reading: "Reading the disc",
  lost: "The drive is gone",
  not_answering: "The drive does not answer, plug it in again",
};

export const emptyPlayer = { up: null, state: null, disc: null };

export function applyEvent(player, { event, data }) {
  if (event === "state") {
    return { ...player, state: data };
  }
  if (event === "position" && player.state) {
    return { ...player, state: { ...player.state, ...data } };
  }
  if (event === "disc") {
    return { ...player, disc: data };
  }
  return player;
}

/**
 * Forgets state and disc while the player is not running.
 */
export function applyLink(player, up) {
  return up ? { ...player, up } : { ...emptyPlayer, up };
}

function noticeText(up, state) {
  if (up === false) {
    return "The player is not running on the deck.";
  }
  if (!state) {
    return "";
  }
  return driveText[state.drive] ?? state.error?.message ?? (state.status === "loading" ? "Loading" : "");
}

/**
 * Turns the player events into what the disc view shows.
 */
export function describePlayer({ up, state, disc }) {
  const current = disc && state && disc.disc_id === state.disc_id ? disc : null;
  const tracks = current?.tracks ?? [];
  const track = tracks.find((each) => each.number === state.track);
  const album = current?.album;
  return {
    title: track?.title ?? album?.title ?? (tracks.length ? "Audio CD" : "Nothing playing"),
    subtitle: [track?.artist ?? album?.artist, track ? album?.title : null].filter(Boolean).join(", "),
    notice: noticeText(up, state),
    tracks,
    releases: current?.candidates ?? [],
    release: album?.release ?? "",
    track: track?.number ?? null,
    elapsed: track ? state.position_ms : 0,
    progress: track?.length_ms ? Math.min(1, state.position_ms / track.length_ms) : 0,
    playing: state?.status === "playing" || state?.status === "loading",
    shuffle: state?.shuffle ?? false,
    volume: state?.volume ?? 0,
  };
}
