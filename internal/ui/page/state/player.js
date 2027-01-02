import { driveText, errorText } from "../messages.js";
import { clock } from "./clock.js";

export const emptyPlayer = { up: null, state: null, disc: null };

/**
 * Whether a position belongs to another song or track than the state. The player
 * can send one of the last song after the state of the next one.
 */
const leftOver = (state, position) =>
  ["path", "track"].some((name) => name in position && (position[name] ?? null) !== (state[name] ?? null));

/**
 * Only a state changes what plays.
 */
export function applyEvent(player, { event, data }) {
  if (event === "state") {
    return { ...player, state: data, seek: null };
  }
  if (event === "position" && player.state && !leftOver(player.state, data)) {
    return { ...player, state: { ...player.state, ...data }, seek: null };
  }
  if (event === "disc") {
    return { ...player, disc: data };
  }
  return player;
}

/**
 * Shows a jump at once, until the player sends a position or a state.
 */
export const withSeek = (player, position_ms) => ({ ...player, seek: position_ms });

export const withVolume = (player, volume) => (player.state ? { ...player, state: { ...player.state, volume } } : player);

export const withoutSeek = (player) => ({ ...player, seek: null });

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
  const error = state.error ? errorText("player", state.error) : null;
  return driveText[state.drive] ?? error ?? (state.status === "loading" ? "Loading" : "");
}

/**
 * What plays or is paused, from a file or from the CD.
 */
export function describePlayback({ state, seek }) {
  const files = state?.source === "files";
  return {
    ready: state !== null,
    locked: !files,
    path: files ? state.path : null,
    playing: files && (state.status === "playing" || state.status === "loading"),
    stopped: state?.status === "stopped",
    elapsed: files ? (seek ?? state.position_ms) : 0,
    error: files && state.error ? errorText("player", state.error) : "",
    shuffle: state?.shuffle ?? false,
    volume: state?.volume ?? 0,
  };
}

/**
 * What the bar shows. On the library tab it belongs to the library. On other
 * tabs it controls what plays, and hides when nothing plays or is paused.
 */
export function describeBar(model, songs, onLibrary) {
  const playback = describePlayback(model);
  const active = Boolean(model.state) && model.state.status !== "stopped";
  if (playback.path) {
    const song = songs?.find(({ path }) => path === playback.path);
    const title = song?.title ?? playback.path.slice(playback.path.lastIndexOf("/") + 1);
    const length_ms = song?.length_ms ?? model.state.song?.length_ms ?? null;
    const seek = length_ms ? { enabled: model.state.status !== "loading" } : null;
    return { ...playback, hidden: false, now: { title, length_ms }, seek };
  }
  if (onLibrary || !active) {
    return { ...playback, hidden: !onLibrary, now: null };
  }
  const cd = describePlayer(model);
  const track = cd.tracks.find(({ number }) => number === cd.track);
  const title = track?.title ?? (cd.track ? `Track ${cd.track}` : "Audio CD");
  return {
    ...playback,
    hidden: false,
    locked: false,
    playing: cd.playing,
    elapsed: model.state.position_ms,
    now: { title, length_ms: track?.length_ms ?? null },
  };
}

/**
 * What the player controls. On the disc page that is the CD, on other pages see
 * describeBar.
 */
export function describeControls(model, songs, page) {
  if (page !== "disc") {
    return describeBar(model, songs, page === "library");
  }
  const cd = describePlayer(model);
  const track = cd.tracks.find(({ number }) => number === cd.track);
  return {
    ...cd,
    hidden: false,
    now: track ? { title: cd.title, length_ms: track.length_ms } : null,
    seek: null,
  };
}

/**
 * The name, artist and source of what plays.
 */
export function describeNow(model, songs) {
  const playback = describePlayback(model);
  if (playback.path) {
    const song = songs?.find(({ path }) => path === playback.path);
    return {
      title: song?.title ?? playback.path.slice(playback.path.lastIndexOf("/") + 1),
      artist: song?.artist ?? "",
      from: song?.album ? `${song.album}, from the library` : "From the library",
      playing: playback.playing,
    };
  }
  const cd = describePlayer(model);
  const track = cd.tracks.find(({ number }) => number === cd.track);
  if (!track) {
    return { title: cd.wide.title, artist: cd.wide.subtitle, from: "", playing: cd.playing };
  }
  return {
    title: cd.title,
    artist: track.artist ?? cd.wide.subtitle,
    from: `${cd.wide.title}, CD track ${track.number}`,
    playing: cd.playing,
  };
}

/**
 * Turns the player events into what the disc view shows.
 */
export function describePlayer({ up, state, disc }) {
  const current = disc && state && disc.disc_id === state.disc_id ? disc : null;
  const tracks = current?.tracks ?? [];
  const track = tracks.find((each) => each.number === state.track);
  const album = current?.album;
  const files = state?.source === "files";
  const running = state?.status === "playing" || state?.status === "loading";
  return {
    ready: state !== null,
    title: track?.title ?? album?.title ?? (tracks.length ? "Audio CD" : "Nothing playing"),
    subtitle: [track?.artist ?? album?.artist, track ? album?.title : null].filter(Boolean).join(", "),
    notice: noticeText(up, state),
    tracks,
    wide: {
      title: album?.title ?? (tracks.length ? "Audio CD" : "Nothing playing"),
      subtitle: album?.artist ?? "",
    },
    releases: current?.candidates ?? [],
    release: album?.release ?? "",
    track: track?.number ?? null,
    elapsed: track ? state.position_ms : 0,
    playing: running && !files,
    stopped: state?.status === "stopped",
    locked: files,
    shuffle: state?.shuffle ?? false,
    volume: state?.volume ?? 0,
  };
}
