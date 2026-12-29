import { clock } from "../state/clock.js";
import { createButton } from "./button.js";
import { element } from "./element.js";
import { createSlider } from "./slider.js";
import { createTransport } from "./transport.js";

export function createPlayerBar(actions) {
  const title = element("span", "bar-title");
  const time = element("span", "bar-time");
  const now = element("div", "bar-now", title, time);
  let length = null;
  const showTime = (elapsed) => {
    time.textContent = length ? `${clock(elapsed)} / ${clock(length)}` : clock(elapsed);
  };
  const seek = createSlider({ label: "Position", name: "bar-seek", step: 1000, format: clock, onInput: showTime, onChange: actions.onSeek });
  const transport = createTransport(actions);
  const volume = createSlider({ label: "Volume", name: "volume", onChange: actions.onVolume });
  let shuffled = false;
  const shuffle = createButton({ label: "Shuffle", name: "bar-shuffle", onClick: () => actions.onShuffle(!shuffled) });
  const bar = element("div", "player-bar", now, seek.element, transport.element, element("div", "bar-row", volume.element, shuffle));

  function update(view) {
    bar.hidden = view.hidden;
    shuffled = view.shuffle;
    const name = view.now?.title ?? "";
    if (title.textContent !== name) {
      title.textContent = name;
    }
    length = view.now?.length_ms ?? null;
    now.hidden = !view.now;
    seek.element.hidden = !view.seek;
    if (view.seek) {
      seek.update({ value: view.elapsed, max: length, enabled: view.seek.enabled });
    }
    showTime(view.seek && seek.dragging() ? seek.value() : view.elapsed);
    transport.update(view);
    volume.update({ value: view.volume, enabled: view.ready });
    shuffle.disabled = !view.ready || view.locked;
    shuffle.setAttribute("aria-pressed", String(view.shuffle));
  }

  return { element: bar, update };
}
