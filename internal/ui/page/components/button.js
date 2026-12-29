import { icon } from "../icons.js";
import { element } from "./element.js";

/**
 * A button with a label, an icon or both. Without a label, give it an aria-label.
 */
export function createButton({ label = "", name = "", icon: picture, onClick }) {
  const button = element("button", `button ${name}`);
  button.type = "button";
  if (picture) {
    button.append(icon(picture));
  }
  if (label) {
    button.append(element("span", "button-label", label));
  }
  button.addEventListener("click", onClick);
  return button;
}

export function setLabel(button, text) {
  const label = button.querySelector(".button-label");
  if (label.textContent !== text) {
    label.textContent = text;
  }
}
