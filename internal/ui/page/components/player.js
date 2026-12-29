import { volumeIcon } from "../icons.js";
import { clock } from "../state/clock.js";
import { createButton, setLabel } from "./button.js";
import { element } from "./element.js";
import { createSlider } from "./slider.js";
import { createTransport } from "./transport.js";

/**
 * The one player of all pages: transport, shuffle, eject, seek bar and volume.
 */
export function createPlayer(actions) {
  const title = element("span", "player-title");
  const time = element("span", "player-time");
  const now = element("button", "player-now", title, time);
  now.type = "button";
  now.addEventListener("click", actions.onOpen);

  let length = null;
  const elapsed = element("span", "seek-time");
  const total = element("span", "seek-time");
  const showTime = (position) => {
    elapsed.textContent = clock(position);
    total.textContent = length ? clock(length) : "";
    time.textContent = length ? `${clock(position)} / ${clock(length)}` : clock(position);
  };
  const seek = createSlider({ label: "Position", name: "seek", step: 1000, format: clock, onInput: showTime, onChange: actions.onSeek });
  const seekRow = element("div", "seek-row", elapsed, seek.element, total);
  const volume = createSlider({ label: "Volume", name: "volume", onChange: actions.onVolume });

  const volumeMark = volume.element.querySelector("span");
  volumeMark.title = "Volume";
  let drawnIcon = "";

  const transport = createTransport(actions);
  let shuffled = false;
  const shuffle = createButton({ label: "Shuffle off", name: "shuffle", icon: "shuffle", onClick: () => actions.onShuffle(!shuffled) });
  const eject = createButton({ label: "Eject", name: "eject", icon: "eject", onClick: actions.onEject });
  const player = element("section", "player card",
    now,
    element("div", "player-buttons", ...transport.buttons, shuffle, eject),
    element("div", "player-side", seekRow, volume.element));
  player.setAttribute("aria-label", "Player");

  function update(view) {
    player.hidden = view.hidden;
    const name = view.now?.title ?? "";
    if (title.textContent !== name) {
      title.textContent = name;
      now.setAttribute("aria-label", `Show what plays: ${name}`);
    }
    length = view.now?.length_ms ?? null;
    now.hidden = !view.now;
    seekRow.hidden = !view.seek;
    if (view.seek) {
      seek.update({ value: view.elapsed, max: length, enabled: view.seek.enabled });
    }
    showTime(view.seek && seek.dragging() ? seek.value() : view.elapsed);
    transport.update(view);
    const { style, custom } = view.volumeIcon;
    if (`${style} ${custom}` !== drawnIcon) {
      drawnIcon = `${style} ${custom}`;
      volumeMark.replaceChildren(volumeIcon(style, custom));
    }
    volume.update({ value: view.volume, enabled: view.ready });
    shuffled = view.shuffle;
    setLabel(shuffle, shuffled ? "Shuffle on" : "Shuffle off");
    shuffle.classList.toggle("selected", shuffled);
    eject.hidden = !view.canEject;
    shuffle.disabled = eject.disabled = !view.ready || view.locked;
  }

  return { element: player, update };
}
