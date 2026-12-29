import { contrast, hexToRgb, hslToRgb, mix, readable, rgbToHex, rgbToHsl } from "./color.js";

const sample = 32;
const minChroma = 40;

/**
 * The strongest color of RGBA pixels as [r, g, b], or null for a gray picture.
 */
export function pickAccent(pixels) {
  const hues = Array.from({ length: 12 }, () => ({ weight: 0, sum: [0, 0, 0] }));
  for (let at = 0; at < pixels.length; at += 4) {
    const [r, g, b] = pixels.slice(at, at + 3);
    const high = Math.max(r, g, b);
    const chroma = high - Math.min(r, g, b);
    if (chroma < minChroma) {
      continue;
    }
    const sector = high === r ? (g - b) / chroma : high === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
    const hue = hues[Math.floor(((sector + 6) % 6) * 2)];
    hue.weight += chroma;
    [r, g, b].forEach((value, index) => {
      hue.sum[index] += value * chroma;
    });
  }
  const best = hues.reduce((a, b) => (b.weight > a.weight ? b : a));
  return best.weight ? best.sum.map((value) => Math.round(value / best.weight)) : null;
}

/**
 * The cover hue with the saturation and lightness of the theme accent, made
 * readable on the card and on the playing row.
 */
export function coverColor(found, accent, card, text, tint) {
  const [, saturation, lightness] = rgbToHsl(accent);
  const color = hslToRgb([rgbToHsl(found)[0], saturation, lightness]);
  const row = mix(color, card, tint);
  const surface = contrast(text, row) < contrast(text, card) ? row : card;
  return readable(color, surface, text, 4.5);
}

/**
 * Sets --cover-accent to the hue of the cover, at the strength of the theme
 * accent, and removes it without a cover or when the choice is off.
 */
export function createCoverAccent() {
  const root = document.documentElement;
  const canvas = document.createElement("canvas");
  canvas.width = sample;
  canvas.height = sample;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  let wanted = "";

  const themeColor = (name) => getComputedStyle(root).getPropertyValue(name).trim();

  return async function update(source, enabled) {
    const theme = ["--color-accent", "--color-card", "--color-text", "--tint"].map(themeColor);
    const key = enabled && source ? [source, ...theme].join() : "";
    if (key === wanted) {
      return;
    }
    wanted = key;
    root.style.removeProperty("--cover-accent");
    if (!key) {
      return;
    }
    const image = new Image();
    image.src = source;
    try {
      await image.decode();
    } catch {
      return;
    }
    if (key !== wanted) {
      return;
    }
    context.clearRect(0, 0, sample, sample);
    context.drawImage(image, 0, 0, sample, sample);
    const found = pickAccent(context.getImageData(0, 0, sample, sample).data);
    if (found) {
      const [accent, card, text] = theme.slice(0, 3).map(hexToRgb);
      root.style.setProperty("--cover-accent", rgbToHex(coverColor(found, accent, card, text, parseFloat(theme[3]) / 100)));
    }
  };
}
