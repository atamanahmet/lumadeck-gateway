import { icon } from "../icons.js";
import { createButton } from "./button.js";

export function createTransport({ onPrevious, onPlay, onPause, onNext }) {
  const element = document.createElement("div");
  element.className = "transport";
  let playing = null;

  function iconButton(name, label, onClick) {
    const button = createButton({ label: "", name: `transport-${name}`, onClick });
    button.setAttribute("aria-label", label);
    button.append(icon(name));
    return button;
  }

  const previous = iconButton("previous", "Previous track", onPrevious);
  const play = iconButton("play", "Play", () => (playing ? onPause() : onPlay()));
  const next = iconButton("next", "Next track", onNext);
  element.append(previous, play, next);

  function update(view) {
    for (const button of [previous, play, next]) {
      button.disabled = !view.ready;
    }
    if (playing === view.playing) {
      return;
    }
    playing = view.playing;
    play.replaceChildren(icon(playing ? "pause" : "play"));
    play.setAttribute("aria-label", playing ? "Pause" : "Play");
  }

  return { element, update };
}
