const MAX_FRAMES = 4096;

/**
 * Reads the structure of a GIF. Pixels are not decompressed here.
 */
export function parseGif(bytes) {
  let at = 0;
  const take = (count) => {
    if (at + count > bytes.length) fail("the file is cut off");
    at += count;
    return bytes.subarray(at - count, at);
  };
  const byte = () => take(1)[0];
  const word = () => {
    const [low, high] = take(2);
    return low | (high << 8);
  };
  const table = (flags) => {
    const raw = take(3 << ((flags & 7) + 1));
    const colors = new Uint32Array(raw.length / 3);
    for (let i = 0; i < colors.length; i++) {
      colors[i] = (raw[3 * i] | (raw[3 * i + 1] << 8) | (raw[3 * i + 2] << 16) | 0xff000000) >>> 0;
    }
    return colors;
  };
  const subBlocks = () => {
    const blocks = [];
    for (let size = byte(); size !== 0; size = byte()) blocks.push(take(size));
    return blocks;
  };

  const signature = String.fromCharCode(...take(6));
  if (signature !== "GIF89a" && signature !== "GIF87a") fail("not a GIF");
  const width = word();
  const height = word();
  const screenFlags = byte();
  take(2);
  if (width === 0 || height === 0) fail("the picture has no size");
  const globalPalette = screenFlags & 0x80 ? table(screenFlags) : null;

  const frames = [];
  let loop = null;
  let control = { delay: 0, disposal: 0, transparent: -1 };
  for (let kind = byte(); kind !== 0x3b; kind = byte()) {
    if (kind === 0x21) {
      const label = byte();
      const blocks = subBlocks();
      const first = blocks[0];
      if (label === 0xf9 && first?.length >= 4) {
        control = {
          delay: first[1] | (first[2] << 8),
          disposal: (first[0] >> 2) & 7,
          transparent: first[0] & 1 ? first[3] : -1,
        };
      } else if (label === 0xff && first && String.fromCharCode(...first) === "NETSCAPE2.0" && blocks[1]?.[0] === 1) {
        loop = blocks[1][1] | (blocks[1][2] << 8);
      }
    } else if (kind === 0x2c) {
      const x = word();
      const y = word();
      const frameWidth = word();
      const frameHeight = word();
      const flags = byte();
      const palette = flags & 0x80 ? table(flags) : globalPalette;
      if (!palette) fail("a frame has no colour table");
      if (frameWidth === 0 || frameHeight === 0 || x + frameWidth > width || y + frameHeight > height) {
        fail("a frame does not fit in the picture");
      }
      const minCodeSize = byte();
      if (minCodeSize < 2 || minCodeSize > 8) fail("bad code size");
      const dataStart = at;
      subBlocks();
      frames.push({
        x, y, width: frameWidth, height: frameHeight, interlaced: (flags & 0x40) !== 0,
        palette, minCodeSize, dataStart, ...control,
      });
      if (frames.length > MAX_FRAMES) fail(`more than ${MAX_FRAMES} frames`);
      control = { delay: 0, disposal: 0, transparent: -1 };
    } else {
      fail("unknown block");
    }
  }
  if (frames.length === 0) fail("no frames");
  return { bytes, width, height, loop, frames };
}

/**
 * Yields every full picture as packed RGBA, 0 is transparent. The same buffer is reused.
 */
export function* composeFrames(gif) {
  const { width, height, frames } = gif;
  const canvas = new Uint32Array(width * height);
  const indices = new Uint8Array(frames.reduce((most, f) => Math.max(most, f.width * f.height), 0));
  let saved = null;
  for (const frame of frames) {
    if (frame.disposal === 3) {
      saved ??= new Uint32Array(canvas.length);
      saved.set(canvas);
    }
    decompress(gif.bytes, frame, indices);
    draw(canvas, width, frame, indices);
    yield { canvas, delay: frame.delay };
    if (frame.disposal === 2) {
      for (let row = frame.y; row < frame.y + frame.height; row++) {
        canvas.fill(0, row * width + frame.x, row * width + frame.x + frame.width);
      }
    } else if (frame.disposal === 3) {
      canvas.set(saved);
    }
  }
}

/**
 * Paints the solid pixels of one frame on the canvas, in interlaced row order when needed.
 */
function draw(canvas, canvasWidth, frame, indices) {
  const passes = frame.interlaced ? [[0, 8], [4, 8], [2, 4], [1, 2]] : [[0, 1]];
  let from = 0;
  for (const [start, step] of passes) {
    for (let row = start; row < frame.height; row += step) {
      let to = (frame.y + row) * canvasWidth + frame.x;
      for (let column = 0; column < frame.width; column++, to++) {
        const index = indices[from++];
        if (index === frame.transparent) continue;
        if (index >= frame.palette.length) fail("a pixel is outside the colour table");
        canvas[to] = frame.palette[index];
      }
    }
  }
}

/**
 * LZW decompression of one frame into the given buffer.
 */
function decompress(bytes, frame, out) {
  const total = frame.width * frame.height;
  const clear = 1 << frame.minCodeSize;
  const prefix = new Uint16Array(4096);
  const suffix = new Uint8Array(4096);
  const stack = new Uint8Array(4097);
  let at = frame.dataStart;
  let left = 0;
  let bits = 0;
  let bitCount = 0;
  let codeSize = frame.minCodeSize + 1;
  let next = clear + 2;
  let previous = -1;
  let first = 0;
  let written = 0;
  while (written < total) {
    while (bitCount < codeSize) {
      if (left === 0) {
        left = bytes[at++];
        if (left === 0) fail("a frame has too little data");
      }
      bits |= bytes[at++] << bitCount;
      bitCount += 8;
      left--;
    }
    let code = bits & ((1 << codeSize) - 1);
    bits >>>= codeSize;
    bitCount -= codeSize;
    if (code === clear) {
      codeSize = frame.minCodeSize + 1;
      next = clear + 2;
      previous = -1;
      continue;
    }
    if (code === clear + 1) fail("a frame has too little data");
    if (code > next || (code === next && previous === -1)) fail("bad compressed data");
    const current = code;
    let depth = 0;
    if (code === next) {
      stack[depth++] = first;
      code = previous;
    }
    while (code >= clear) {
      stack[depth++] = suffix[code];
      code = prefix[code];
    }
    first = code;
    stack[depth++] = first;
    while (depth > 0 && written < total) out[written++] = stack[--depth];
    if (previous !== -1 && next < 4096) {
      prefix[next] = previous;
      suffix[next] = first;
      next++;
      if (next === 1 << codeSize && codeSize < 12) codeSize++;
    }
    previous = current;
  }
}

/**
 * Throws the error for a file that cannot be read.
 */
function fail(reason) {
  throw new Error(`Bad GIF: ${reason}`);
}
