import { createButton } from "./button.js";
import { createChoice } from "./choice.js";
import { element as create } from "./element.js";
import { createSlider } from "./slider.js";

const sliders = [
  ["brightness", "Brightness", 10, 150],
  ["contrast", "Contrast", 50, 200],
  ["gamma", "Gamma, higher is darker", 50, 250],
  ["saturation", "Saturation", 0, 200],
];
const normal = 100;
const fits = [["fit", "Fit"], ["fill", "Fill"], ["stretch", "Stretch"]];

/**
 * The picture settings of the panel. Every change sends all values. An older
 * screen reports no fit, then none is sent.
 */
export function createPicture({ onChange, name = "picture-fit" }) {
  const element = document.createElement("div");
  element.className = "picture-controls";
  const note = document.createElement("p");
  note.setAttribute("role", "status");

  let fit = null;
  const change = (values) => onChange(fit ? { ...values, fit } : values);
  const send = () => change(Object.fromEntries(controls.map(([key, slider]) => [key, slider.value()])));
  const controls = sliders.map(([key, label, min, max]) =>
    [key, createSlider({ label, name: key, min, max, onChange: send })]);
  const reset = createButton({
    label: "Reset",
    name: "picture-reset",
    onClick: () => {
      fit &&= "fit";
      change(Object.fromEntries(sliders.map(([key]) => [key, normal])));
    },
  });
  const shape = createChoice({
    name,
    label: "Animation size",
    options: fits,
    onPick: (value) => {
      fit = value;
      send();
    },
  });
  const shapeField = create("div", "picture-fit",
    create("p", "field", "Animation size"), shape.element,
    create("p", "field", "Fit adds black bars, Fill crops, Stretch changes the shape."));
  element.append(note, ...controls.map(([, slider]) => slider.element), shapeField, reset);

  function update({ picture, pictureNote }) {
    if (note.textContent !== pictureNote) {
      note.textContent = pictureNote;
    }
    const enabled = picture !== null;
    for (const [key, slider] of controls) {
      slider.update({ value: picture?.[key] ?? normal, enabled });
    }
    fit = picture?.fit ?? null;
    shape.update(fit ?? "fit", fit !== null);
    reset.disabled = !enabled;
  }

  return { element, update };
}
