import { icon } from "../icons.js";
import { createButton } from "./button.js";

export function createTransport({ onPrevious, onPlay, onPause, onNext, onStop }) {
  let playing = null;

  function iconButton(name, label, onClick) {
    const button = createButton({ name: `transport-${name}`, icon: name, onClick });
    button.setAttribute("aria-label", label);
    return button;
  }

  const previous = iconButton("previous", "Previous track", onPrevious);
  const play = iconButton("play", "Play", () => (playing ? onPause() : onPlay()));
  play.classList.add("primary");
  const next = iconButton("next", "Next track", onNext);
  const stop = iconButton("stop", "Stop", onStop);

  function update(view) {
    play.disabled = !view.ready;
    previous.disabled = next.disabled = !view.ready || view.locked;
    stop.disabled = !view.ready || view.locked || view.stopped;
    if (playing === view.playing) {
      return;
    }
    playing = view.playing;
    play.replaceChildren(icon(playing ? "pause" : "play"));
    play.setAttribute("aria-label", playing ? "Pause" : "Play");
  }

  return { buttons: [previous, play, next, stop], update };
}
