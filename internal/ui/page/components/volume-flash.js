import { element } from "./element.js";

const shownFor = 1200;

/**
 * Shows the volume for a moment inside a dialog, as nothing outside a modal can
 * lie above it.
 */
export function createVolumeFlash() {
  const flash = element("p", "volume-flash");
  flash.setAttribute("role", "status");
  let timer = 0;

  return (dialog, value) => {
    flash.textContent = `Volume ${value}`;
    dialog.append(flash);
    clearTimeout(timer);
    timer = setTimeout(() => flash.remove(), shownFor);
  };
}
