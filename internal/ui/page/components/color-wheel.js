import { hexToHsl, hslToHex } from "../state/color.js";
import { element } from "./element.js";
import { createSlider } from "./slider.js";

const hueStep = 3;
const saturationStep = 2;
const keys = { ArrowLeft: [-hueStep, 0], ArrowRight: [hueStep, 0], ArrowUp: [0, saturationStep], ArrowDown: [0, -saturationStep] };

/**
 * Picks a color: hue around the wheel, saturation from the middle out, and a
 * lightness slider. Keeps its own values, so a gray keeps its hue.
 */
export function createColorWheel({ onPick }) {
  let color = [0, 0, 50];
  const thumb = element("span", "wheel-thumb");
  const wheel = element("div", "wheel", thumb);
  wheel.tabIndex = 0;
  wheel.setAttribute("role", "slider");
  wheel.setAttribute("aria-valuemin", "0");
  wheel.setAttribute("aria-valuemax", "359");
  const lightness = createSlider({ label: "Lightness", name: "lightness", onInput: pickLightness, onChange: pickLightness });
  const picker = element("div", "color-picker", wheel, lightness.element);

  function show() {
    const [hue, saturation] = color;
    const angle = (hue * Math.PI) / 180;
    thumb.style.setProperty("--x", `${50 + Math.sin(angle) * saturation * 0.5}%`);
    thumb.style.setProperty("--y", `${50 - Math.cos(angle) * saturation * 0.5}%`);
    thumb.style.setProperty("--picked", hslToHex(color));
    wheel.setAttribute("aria-valuenow", String(Math.round(hue) % 360));
    wheel.setAttribute("aria-valuetext", `Hue ${Math.round(hue) % 360}, saturation ${Math.round(saturation)} percent. Left and right turn the hue, up and down change the saturation.`);
  }

  function pick(hue, saturation, light = color[2]) {
    color = [(hue + 360) % 360, Math.max(0, Math.min(100, saturation)), light];
    show();
    onPick(hslToHex(color));
  }

  function pickLightness(value) {
    pick(color[0], color[1], value);
  }

  function pickAt(event) {
    const box = wheel.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    pick((Math.atan2(x, -y) * 180) / Math.PI, (Math.hypot(x, y) / (box.width / 2)) * 100);
  }

  wheel.addEventListener("pointerdown", (event) => {
    wheel.setPointerCapture(event.pointerId);
    pickAt(event);
  });
  wheel.addEventListener("pointermove", (event) => {
    if (wheel.hasPointerCapture(event.pointerId)) {
      pickAt(event);
    }
  });
  wheel.addEventListener("keydown", (event) => {
    if (event.key in keys) {
      event.preventDefault();
      const [hue, saturation] = keys[event.key];
      pick(color[0] + hue, color[1] + saturation);
    }
  });

  function update(label, hex) {
    wheel.setAttribute("aria-label", `${label} color`);
    if (hslToHex(color) !== hex) {
      color = hexToHsl(hex);
      show();
    }
    lightness.update({ value: Math.round(color[2]), enabled: true });
  }

  show();
  return { element: picker, update };
}
