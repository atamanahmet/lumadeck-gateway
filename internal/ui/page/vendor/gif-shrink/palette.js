const CACHE_LIMIT = 1 << 16;

/**
 * The colours of the source, when they fit in one table. Otherwise null.
 * The transparent index is -1 when the table is full and no pixel can be transparent.
 */
export function sourcePalette(gif) {
  const colors = new Set();
  for (const frame of gif.frames) {
    for (let i = 0; i < frame.palette.length; i++) {
      if (i !== frame.transparent) colors.add(frame.palette[i]);
    }
    if (colors.size > 256) return null;
  }
  if (colors.size < 256) return { colors: [...colors], transparent: colors.size };
  return canBeTransparent(gif) ? null : { colors: [...colors], transparent: -1 };
}

/**
 * Tells if any full picture can have a transparent pixel.
 */
function canBeTransparent({ width, height, frames }) {
  const [first] = frames;
  return first.width !== width || first.height !== height || first.transparent !== -1
    || first.disposal === 3 || frames.some((frame) => frame.disposal === 2);
}

/**
 * Collects the colours of many pictures and builds a table for them by median cut.
 */
export function createHistogram() {
  const count = new Float64Array(1 << 15);
  const sums = [new Float64Array(1 << 15), new Float64Array(1 << 15), new Float64Array(1 << 15)];
  return {
    add(pixels) {
      for (const pixel of pixels) {
        if (pixel === 0) continue;
        const bin = ((pixel & 0xf8) << 7) | ((pixel & 0xf800) >>> 6) | ((pixel & 0xf80000) >>> 19);
        count[bin]++;
        sums[0][bin] += pixel & 0xff;
        sums[1][bin] += (pixel >>> 8) & 0xff;
        sums[2][bin] += (pixel >>> 16) & 0xff;
      }
    },
    palette(size) {
      const entries = [];
      for (let bin = 0; bin < count.length; bin++) {
        if (count[bin] > 0) {
          entries.push({ count: count[bin], channels: sums.map((sum) => sum[bin] / count[bin]) });
        }
      }
      const colors = medianCut(entries, size).map(average);
      return { colors, transparent: colors.length };
    },
  };
}

/**
 * Splits the colours into at most the given number of boxes.
 */
function medianCut(entries, size) {
  const boxes = entries.length ? [measure(entries)] : [];
  while (boxes.length < size) {
    let best = -1;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].score > 0 && (best === -1 || boxes[i].score > boxes[best].score)) best = i;
    }
    if (best === -1) break;
    const { entries: list, channel, total } = boxes[best];
    list.sort((a, b) => a.channels[channel] - b.channels[channel]);
    let seen = 0;
    let cut = 0;
    while (cut < list.length - 1 && seen < total / 2) seen += list[cut++].count;
    boxes[best] = measure(list.slice(0, cut));
    boxes.push(measure(list.slice(cut)));
  }
  return boxes.map((box) => box.entries);
}

/**
 * Finds the widest channel of a box and how much a split would help.
 */
function measure(entries) {
  let channel = 0;
  let range = 0;
  for (let c = 0; c < 3; c++) {
    let low = 255;
    let high = 0;
    for (const entry of entries) {
      low = Math.min(low, entry.channels[c]);
      high = Math.max(high, entry.channels[c]);
    }
    if (high - low > range) {
      range = high - low;
      channel = c;
    }
  }
  const total = entries.reduce((sum, entry) => sum + entry.count, 0);
  return { entries, channel, total, score: entries.length > 1 ? range * total : 0 };
}

/**
 * The mean colour of a box, weighted by how often each colour is used.
 */
function average(entries) {
  const sum = [0, 0, 0];
  let total = 0;
  for (const { count, channels } of entries) {
    total += count;
    for (let c = 0; c < 3; c++) sum[c] += channels[c] * count;
  }
  const [red, green, blue] = sum.map((value) => Math.round(value / total));
  return (red | (green << 8) | (blue << 16) | 0xff000000) >>> 0;
}

/**
 * Makes a function that turns packed pixels into the nearest table indices, without dithering.
 */
export function createMapper({ colors, transparent }) {
  const cache = new Map();
  const nearest = (pixel) => {
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < colors.length; i++) {
      const red = (pixel & 0xff) - (colors[i] & 0xff);
      const green = ((pixel >>> 8) & 0xff) - ((colors[i] >>> 8) & 0xff);
      const blue = ((pixel >>> 16) & 0xff) - ((colors[i] >>> 16) & 0xff);
      const distance = 2 * red * red + 4 * green * green + 3 * blue * blue;
      if (distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    }
    return best;
  };
  return (pixels, out) => {
    for (let i = 0; i < pixels.length; i++) {
      const pixel = pixels[i];
      if (pixel === 0) {
        out[i] = transparent;
        continue;
      }
      let index = cache.get(pixel);
      if (index === undefined) {
        index = nearest(pixel);
        if (cache.size >= CACHE_LIMIT) cache.clear();
        cache.set(pixel, index);
      }
      out[i] = index;
    }
    return out;
  };
}
