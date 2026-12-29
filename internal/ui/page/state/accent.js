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

function luminance(color) {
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
 * Moves color toward the text color until it is easy to read on the background.
 */
export function readable(color, background, text, target) {
  for (let step = 0; step < 10; step += 1) {
    const mixed = color.map((value, index) => Math.round(value + ((text[index] - value) * step) / 10));
    if (contrast(mixed, background) >= target) {
      return mixed;
    }
  }
  return text;
}

/**
 * Sets --cover-accent from the cover, and removes it without one. A theme that
 * does not use the variable keeps its own color.
 */
export function createCoverAccent() {
  const root = document.documentElement;
  const canvas = document.createElement("canvas");
  canvas.width = sample;
  canvas.height = sample;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  let wanted = "";

  function themeColor(name) {
    context.fillStyle = getComputedStyle(root).getPropertyValue(name);
    context.fillRect(0, 0, 1, 1);
    return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
  }

  return async function update(source) {
    if (source === wanted) {
      return;
    }
    wanted = source;
    root.style.removeProperty("--cover-accent");
    if (!source) {
      return;
    }
    const image = new Image();
    image.src = source;
    try {
      await image.decode();
    } catch {
      return;
    }
    if (source !== wanted) {
      return;
    }
    context.clearRect(0, 0, sample, sample);
    context.drawImage(image, 0, 0, sample, sample);
    const accent = pickAccent(context.getImageData(0, 0, sample, sample).data);
    if (accent) {
      const target = Number(getComputedStyle(root).getPropertyValue("--accent-contrast"));
      const color = readable(accent, themeColor("--color-background"), themeColor("--color-text"), target);
      root.style.setProperty("--cover-accent", `rgb(${color.join(" ")})`);
    }
  };
}
