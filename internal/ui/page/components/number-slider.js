import { element } from "./element.js";
import { createSlider } from "./slider.js";

/**
 * A slider and a number box for one value. A typed value is used on Enter or
 * when the box is left. The slider starts at sliderMin and reaches further down
 * when the value is lower.
 */
export function createNumberSlider({ name, label, boxLabel = label, min, max, sliderMin = min, format, onInput, onChange }) {
  const inRange = (value) => Math.min(max, Math.max(min, Math.round(value)));
  const box = element("input");
  const slider = createSlider({ label, name, min: sliderMin, max, format,
    onInput: (value, byWheel) => {
      box.value = value;
      onInput?.(value, byWheel);
    },
    onChange });
  box.type = "number";
  box.min = min;
  box.max = max;
  box.step = 1;
  box.setAttribute("aria-label", boxLabel);
  let typing = false;
  let shown = "";

  box.addEventListener("input", () => (typing = true));
  box.addEventListener("blur", () => {
    typing = false;
    box.value = shown;
  });
  box.addEventListener("change", () => {
    typing = false;
    if (box.value === "") {
      box.value = shown;
    } else {
      onChange(inRange(Number(box.value)));
    }
  });

  function update(value) {
    const known = value !== undefined && value !== null;
    slider.update({ value: known ? value : sliderMin, min: known ? Math.min(sliderMin, value) : sliderMin, enabled: known });
    shown = known ? String(value) : "";
    box.disabled = !known;
    if (!typing && !slider.dragging()) {
      box.value = shown;
    }
  }

  return { nodes: [slider.element, box], update };
}
