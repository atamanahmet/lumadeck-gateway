import { clock } from "../state/clock.js";
import { createButton } from "./button.js";
import { element } from "./element.js";

/**
 * One song with its own buttons. The key finds a button again after a redraw.
 */
export function songRow(song, { number = "", onPlay, actions }) {
  const button = element("button", "song",
    element("span", "song-number", String(number)),
    element("span", "song-names", element("span", "song-title", song.title), element("span", "song-artist", song.artist ?? "")),
    element("span", "song-length", song.length_ms === null ? "" : clock(song.length_ms)));
  button.type = "button";
  button.dataset.key = `play ${song.path}`;
  button.dataset.path = song.path;
  button.dataset.length = song.length_ms ?? "";
  button.addEventListener("click", onPlay);

  const extra = actions.map(({ label, name, onClick }) => {
    const action = createButton({ label, name: "song-action", onClick });
    action.setAttribute("aria-label", `${name} ${song.title}`);
    action.dataset.key = `${name} ${song.path}`;
    return action;
  });
  return element("li", "", button, ...extra);
}

/**
 * Fills the row of the playing file.
 */
export function markPlaying(list, path, elapsed) {
  for (const button of list.querySelectorAll(".song")) {
    const playing = button.dataset.path === path;
    const length = Number(button.dataset.length);
    button.setAttribute("aria-current", String(playing));
    button.style.setProperty("--progress", `${playing && length ? Math.min(100, (elapsed / length) * 100) : 0}%`);
  }
}
