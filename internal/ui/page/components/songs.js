import { clock } from "../state/clock.js";
import { createButton } from "./button.js";
import { element } from "./element.js";
import { cuttable } from "./full-text.js";

/**
 * One song with its own buttons. The key finds a button again after a redraw.
 */
export function songRow(song, { number = "", art, onPlay, actions }) {
  const button = element("button", "song",
    element("span", "song-number", String(number)),
    ...(art ? [art] : []),
    element("span", "song-names", cuttable(element("span", "song-title", song.title)), element("span", "song-artist", song.artist ?? "")),
    element("span", "song-length", song.length_ms === null ? "" : clock(song.length_ms)));
  button.type = "button";
  button.dataset.key = `play ${song.path}`;
  button.dataset.path = song.path;
  button.addEventListener("click", onPlay);

  const extra = actions.map(({ label, name, icon, tone = "", onClick }) => {
    const action = createButton({ label, icon, name: `song-action ${tone}`, onClick });
    action.setAttribute("aria-label", `${name} ${song.title}`);
    action.dataset.key = `${name} ${song.path}`;
    return action;
  });
  return element("li", "", button, ...extra);
}

/**
 * Marks the row of the playing file.
 */
export function markPlaying(list, path) {
  for (const button of list.querySelectorAll(".song")) {
    button.setAttribute("aria-current", String(button.dataset.path === path));
  }
}
