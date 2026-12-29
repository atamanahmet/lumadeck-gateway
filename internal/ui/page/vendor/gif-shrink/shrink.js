import { composeFrames, parseGif } from "./decode.js";
import { createEncoder } from "./encode.js";
import { createHistogram, createMapper, sourcePalette } from "./palette.js";
import { createResizer } from "./resize.js";

const MAX_BYTES = 64 << 20;
const MAX_PIXELS = 1 << 22;
const MAX_TOTAL_PIXELS = 1 << 29;

/**
 * Scales an animated GIF down so that its short side is shortSide. A smaller one is returned as it is.
 * onProgress gets the finished and the total number of steps.
 */
export function shrinkGif(input, { shortSide = 240, onProgress } = {}) {
  if (!Number.isInteger(shortSide) || shortSide < 1) throw new RangeError("shortSide must be a positive whole number");
  if (input.length > MAX_BYTES) throw new Error(`GIF is larger than ${MAX_BYTES >> 20} MiB`);
  const gif = parseGif(input);
  const frames = gif.frames.length;
  const short = Math.min(gif.width, gif.height);
  if (short <= shortSide) {
    return { bytes: input, width: gif.width, height: gif.height, frames, changed: false };
  }
  const pixels = gif.width * gif.height;
  if (pixels > MAX_PIXELS) throw new Error(`GIF picture is too large: ${gif.width} x ${gif.height}`);
  if (pixels * frames > MAX_TOTAL_PIXELS) throw new Error(`GIF is too long for its size: ${frames} frames`);

  const width = Math.round((gif.width * shortSide) / short);
  const height = Math.round((gif.height * shortSide) / short);
  const resize = createResizer(gif.width, gif.height, width, height);

  let palette = sourcePalette(gif);
  const total = palette ? frames : frames * 2;
  let done = 0;
  const step = () => onProgress?.(++done, total);

  if (!palette) {
    const histogram = createHistogram();
    for (const { canvas } of composeFrames(gif)) {
      histogram.add(resize(canvas));
      step();
    }
    palette = histogram.palette(255);
  }

  const map = createMapper(palette);
  const encoder = createEncoder({ width, height, ...palette, loop: gif.loop });
  const indices = new Uint8Array(width * height);
  for (const { canvas, delay } of composeFrames(gif)) {
    encoder.add(map(resize(canvas), indices), delay);
    step();
  }
  return { bytes: encoder.finish(), width, height, frames, changed: true };
}
