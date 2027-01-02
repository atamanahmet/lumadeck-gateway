import { knobNear } from "../state/cap-position.js";
import { element } from "./element.js";

const keyRest = 700;

/**
 * A size token in pixels.
 */
function pixels(token) {
  const root = getComputedStyle(document.documentElement);
  return parseFloat(root.getPropertyValue(token)) * parseFloat(root.fontSize);
}

/**
 * The maximum volume on the volume bar: hatch, mark, number and the drag layer.
 * The layer is a range on the scale of the bar, so keys and screen readers work.
 * It reports on release, with the keyboard once the keys rest.
 */
export function createCapMarker(bar, onChange) {
  const input = element("input", "cap-marker");
  input.type = "range";
  input.min = 0;
  input.max = 100;
  input.setAttribute("aria-label", "Maximum volume");
  const mark = element("span", "cap-mark");
  const text = element("span", "cap-text");
  mark.setAttribute("aria-hidden", "true");
  text.setAttribute("aria-hidden", "true");
  const track = element("span", "volume-track");
  bar.replaceWith(track);
  track.append(bar, input, mark, text);
  let editing = false;
  let keys = false;
  let timer = 0;

  /**
   * Puts hatch, mark and number where the knob would be at this value. The drag
   * layer leaves the knob free while the knob is close, and always at 100.
   */
  function draw() {
    const max = Number(input.value);
    track.style.setProperty("--at", max / 100);
    track.classList.toggle("capped", max < 100);
    text.textContent = max < 100 ? `max ${max}` : "100";
    const travel = bar.clientWidth - pixels("--slider-thumb");
    const reach = (pixels("--size-touch") + pixels("--slider-thumb")) / 2;
    input.classList.toggle("near", max === 100 || knobNear(Number(bar.value), max, travel, reach));
  }

  function commit() {
    clearTimeout(timer);
    if (editing) {
      editing = false;
      onChange(Number(input.value));
    }
  }

  input.addEventListener("keydown", () => {
    keys = true;
    clearTimeout(timer);
  });
  input.addEventListener("pointerdown", () => (keys = false));
  input.addEventListener("input", () => {
    editing = true;
    input.value = Math.max(1, Number(input.value));
    draw();
  });
  input.addEventListener("change", () => {
    clearTimeout(timer);
    timer = setTimeout(commit, keys ? keyRest : 0);
  });
  input.addEventListener("keyup", () => {
    if (editing) {
      clearTimeout(timer);
      timer = setTimeout(commit, keyRest);
    }
  });
  input.addEventListener("pointerup", () => (timer = setTimeout(commit)));
  input.addEventListener("blur", commit);
  bar.addEventListener("input", draw);
  new ResizeObserver(draw).observe(bar);

  /**
   * max is null on a player without a cap.
   */
  function update({ max, editable, style }) {
    const known = max !== null;
    if (!editing && known) {
      input.value = max;
    }
    track.dataset.mark = style;
    track.classList.toggle("known", known);
    track.classList.toggle("editable", known && editable);
    input.hidden = !known || !editable;
    draw();
    if (!known) {
      track.classList.remove("capped");
    }
  }

  return { update };
}
