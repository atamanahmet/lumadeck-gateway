import { createButton } from "./button.js";
import { createSlider } from "./slider.js";

const sliders = [
  ["brightness", "Brightness", 10, 150],
  ["contrast", "Contrast", 50, 200],
  ["gamma", "Gamma, higher is darker", 50, 250],
  ["saturation", "Saturation", 0, 200],
];
const normal = 100;

/**
 * The picture settings of the panel. Every change sends all four values.
 */
export function createPicture({ onChange }) {
  const element = document.createElement("div");
  element.className = "picture-controls";
  const note = document.createElement("p");
  note.setAttribute("role", "status");

  const send = () => onChange(Object.fromEntries(controls.map(([key, slider]) => [key, slider.value()])));
  const controls = sliders.map(([key, label, min, max]) =>
    [key, createSlider({ label, name: key, min, max, onChange: send })]);
  const reset = createButton({
    label: "Reset",
    name: "picture-reset",
    onClick: () => onChange(Object.fromEntries(sliders.map(([key]) => [key, normal]))),
  });
  element.append(note, ...controls.map(([, slider]) => slider.element), reset);

  function update({ picture, pictureNote }) {
    if (note.textContent !== pictureNote) {
      note.textContent = pictureNote;
    }
    const enabled = picture !== null;
    for (const [key, slider] of controls) {
      slider.update({ value: picture?.[key] ?? normal, enabled });
    }
    reset.disabled = !enabled;
  }

  return { element, update };
}
