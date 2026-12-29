import { createButton } from "./button.js";
import { createChoice } from "./choice.js";
import { element } from "./element.js";
import { createSlider } from "./slider.js";

const roles = [
  { role: "heading", title: "Headings", min: 80, max: 140, weight: "700" },
  { role: "body", title: "Text", min: 90, max: 130, weight: "400" },
];
const weights = [["300", "Light"], ["400", "Normal"], ["600", "Semibold"], ["700", "Bold"]];
const styles = [["normal", "Upright"], ["italic", "Italic"]];

/**
 * Size, weight and italic of headings and of text.
 */
export function createTextStyle({ onChange }) {
  const groups = roles.map(({ role, title, min, max }) => {
    const size = createSlider({ label: "Size", name: "text-size", min, max, step: 5, format: (value) => `${value}%`,
      onChange: (value) => onChange(`${role}Size`, value) });
    size.element.querySelector("input").setAttribute("aria-label", `${title} size`);
    const weight = createChoice({ name: `${role}-weight`, label: `${title} weight`, options: weights,
      onPick: (value) => onChange(`${role}Weight`, value) });
    const style = createChoice({ name: `${role}-style`, label: `${title} style`, options: styles,
      onPick: (value) => onChange(`${role}Style`, value) });
    const node = element("div", "text-style", element("p", "field", title), size.element, weight.element, style.element);

    function update(values) {
      size.update({ value: values[`${role}Size`], enabled: true });
      weight.update(values[`${role}Weight`], true);
      style.update(values[`${role}Style`], true);
    }

    return { node, update };
  });

  const reset = createButton({ label: "Reset size and style", onClick: () => roles.forEach(({ role, weight }) => {
    onChange(`${role}Size`, 100);
    onChange(`${role}Weight`, weight);
    onChange(`${role}Style`, "normal");
  }) });

  return { nodes: [...groups.map(({ node }) => node), reset], update: (values) => groups.forEach(({ update }) => update(values)) };
}
