export const hexToRgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

export const rgbToHex = (color) => `#${color.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

/**
 * Returns [hue in degrees, saturation in percent, lightness in percent].
 */
export function rgbToHsl(color) {
  const [r, g, b] = color.map((value) => value / 255);
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const chroma = high - low;
  const light = (high + low) / 2;
  if (!chroma) {
    return [0, 0, light * 100];
  }
  const sector = high === r ? (g - b) / chroma : high === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  return [((sector + 6) % 6) * 60, (chroma / (1 - Math.abs(2 * light - 1))) * 100, light * 100];
}

export function hslToRgb([hue, saturation, lightness]) {
  const light = lightness / 100;
  const range = (saturation / 100) * Math.min(light, 1 - light);
  return [0, 8, 4].map((offset) => {
    const at = (offset + hue / 30) % 12;
    return Math.round(255 * (light - range * Math.max(-1, Math.min(at - 3, 9 - at, 1))));
  });
}

export const hexToHsl = (hex) => rgbToHsl(hexToRgb(hex));
export const hslToHex = (hsl) => rgbToHex(hslToRgb(hsl));

export function luminance(color) {
  const [r, g, b] = color.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(first, second) {
  const [low, high] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

/**
 * The share of the first color, from 0 to 1, over the second.
 */
export const mix = (first, second, share) =>
  first.map((value, index) => Math.round(value * share + second[index] * (1 - share)));

/**
 * Moves color toward the text color until it is easy to read on the background.
 */
export function readable(color, background, text, target) {
  for (let step = 0; step < 10; step += 1) {
    const mixed = mix(text, color, step / 10);
    if (contrast(mixed, background) >= target) {
      return mixed;
    }
  }
  return text;
}
