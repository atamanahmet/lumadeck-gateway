import { offsetLimit, offsetStep, offsetText } from "../state/lyrics-offset.js";
import { element } from "./element.js";
import { createSlider } from "./slider.js";

/**
 * A lyrics timing slider with the meaning of its sign under it.
 */
export function createOffsetSlider({ label, name, onChange }) {
  const slider = createSlider({ label, name, min: -offsetLimit, max: offsetLimit, step: offsetStep, format: offsetText, onChange });
  const help = element("p", "field", "Negative: the next line shows earlier. Positive: later.");
  return { nodes: [slider.element, help], update: (value) => slider.update({ value, enabled: true }) };
}
