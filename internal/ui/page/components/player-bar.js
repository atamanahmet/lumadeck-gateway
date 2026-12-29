import { clock } from "../state/clock.js";
import { createButton } from "./button.js";
import { element } from "./element.js";
import { createSlider } from "./slider.js";
import { createTransport } from "./transport.js";

export function createPlayerBar(actions) {
  const title = element("span", "bar-title");
  const time = element("span", "bar-time");
  const now = element("div", "bar-now", title, time);
  const transport = createTransport(actions);
  const volume = createSlider({ label: "Volume", name: "volume", onChange: actions.onVolume });
  let shuffled = false;
  const shuffle = createButton({ label: "Shuffle", name: "bar-shuffle", onClick: () => actions.onShuffle(!shuffled) });
  const bar = element("div", "player-bar", now, transport.element, element("div", "bar-row", volume.element, shuffle));

  function update(view) {
    bar.hidden = view.hidden;
    shuffled = view.shuffle;
    const name = view.now?.title ?? "";
    if (title.textContent !== name) {
      title.textContent = name;
    }
    const length = view.now?.length_ms;
    now.hidden = !view.now;
    time.textContent = length ? `${clock(view.elapsed)} / ${clock(length)}` : clock(view.elapsed);
    now.style.setProperty("--progress", `${length ? Math.min(100, (view.elapsed / length) * 100) : 0}%`);
    transport.update(view);
    volume.update({ value: view.volume, enabled: view.ready });
    shuffle.disabled = !view.ready || view.locked;
    shuffle.setAttribute("aria-pressed", String(view.shuffle));
  }

  return { element: bar, update };
}
