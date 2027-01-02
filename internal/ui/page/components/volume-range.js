import { createButton } from "./button.js";
import { element } from "./element.js";
import { createNumberSlider } from "./number-slider.js";

const ends = [["min_db", "Quietest (1%)"], ["max_db", "Loudest (100%)"]];
const lowest = -750;
const highest = 0;
const sliderLowest = -100;

/**
 * One end of the range, sent while dragging, and once after a wheel turn.
 */
function createEnd(key, label, onChange) {
  const send = (value) => onChange(key, value);
  const control = createNumberSlider({ name: key, label, boxLabel: `${label} in dB`, min: lowest, max: highest,
    sliderMin: sliderLowest, format: (value) => `${value} dB`,
    onInput: (value, byWheel) => byWheel || send(value), onChange: send });
  return { element: element("div", "volume-end", ...control.nodes, element("span", "", "dB")), update: control.update };
}

/**
 * The dB of each end of the volume bar. Changes are sent while dragging.
 */
export function createVolumeRangeSetting({ onChange, onReset, onSave }) {
  const note = element("p", "volume-range-note");
  note.setAttribute("role", "status");
  const controls = ends.map(([key, label]) => [key, createEnd(key, label, onChange)]);
  const reset = createButton({ label: "Reset", onClick: onReset });
  const save = createButton({ label: "Save", name: "primary", onClick: onSave });
  const node = element("div", "volume-range",
    element("p", "field", "How loud the volume bar's lowest and highest points are."),
    note, ...controls.map(([, end]) => end.element), element("div", "volume-range-actions", reset, save));

  function update({ range, note: text, dirty }) {
    if (note.textContent !== text) {
      note.textContent = text;
    }
    for (const [key, end] of controls) {
      end.update(range?.[key]);
    }
    reset.disabled = range === null;
    save.disabled = !dirty;
  }

  return { element: node, update };
}
