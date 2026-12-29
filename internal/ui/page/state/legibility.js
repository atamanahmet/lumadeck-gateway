import { contrast, hexToHsl, hexToRgb, hslToRgb, mix, rgbToHex } from "./color.js";

const target = 4.5;
const rules = [
  { name: "text", label: "Text", on: ["background", "card", "button"] },
  { name: "accent", label: "Accent", on: ["card", "tint"] },
  { name: "danger", label: "Danger", on: ["card", "button"] },
];

/**
 * The nearest lightness of the color that reads on all surfaces, else black or
 * white, whichever reads better.
 */
function readableOn(hex, surfaces) {
  const [hue, saturation, lightness] = hexToHsl(hex);
  const worst = (color) => Math.min(...surfaces.map((surface) => contrast(color, surface)));
  for (let step = 1; step <= 100; step += 1) {
    for (const next of [lightness - step, lightness + step]) {
      if (next >= 0 && next <= 100) {
        const color = hslToRgb([hue, saturation, next]);
        if (worst(color) >= target) {
          return rgbToHex(color);
        }
      }
    }
  }
  return worst([0, 0, 0]) > worst([255, 255, 255]) ? "#000000" : "#ffffff";
}

/**
 * The colors that are hard to read, each with a readable one. tint is the share
 * of the accent in the playing row.
 */
export function problems(colors, tint) {
  const rgb = Object.fromEntries(Object.entries(colors).map(([name, hex]) => [name, hexToRgb(hex)]));
  return rules.flatMap(({ name, label, on }) => {
    const surfaces = on.map((each) => (each === "tint" ? mix(rgb.accent, rgb.card, tint) : rgb[each]));
    if (surfaces.every((surface) => contrast(rgb[name], surface) >= target)) {
      return [];
    }
    return [{ name, label, suggestion: readableOn(colors[name], surfaces) }];
  });
}
