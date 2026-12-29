const KEEP = 1;
const CLEAR = 2;

/**
 * Writes an animation from full frames of table indices. Only the changed area of a frame is stored.
 * One frame is held back, because its disposal depends on the frame after it.
 */
export function createEncoder({ width, height, colors, transparent, loop }) {
  const bits = Math.max(1, Math.ceil(Math.log2(colors.length + (transparent === -1 ? 0 : 1))));
  const minCodeSize = Math.max(2, bits);
  const out = createWriter();
  const shown = new Uint8Array(width * height);
  const full = { x: 0, y: 0, width, height };
  let pending = null;

  out.text("GIF89a");
  out.words(width, height);
  out.bytes(0x80 | 0x70 | (bits - 1), 0, 0);
  for (let i = 0; i < 1 << bits; i++) {
    const color = colors[i] ?? 0;
    out.bytes(color & 0xff, (color >>> 8) & 0xff, (color >>> 16) & 0xff);
  }
  if (loop !== null) {
    out.bytes(0x21, 0xff, 11);
    out.text("NETSCAPE2.0");
    out.bytes(3, 1, loop & 0xff, loop >> 8, 0);
  }

  const compress = (area, pixels) => ({ ...area, data: lzw(pixels, minCodeSize) });

  const writePending = (disposal) => {
    const { x, y, width: w, height: h, data, delay } = pending;
    out.bytes(0x21, 0xf9, 4, (disposal << 2) | (transparent === -1 ? 0 : 1));
    out.words(delay);
    out.bytes(Math.max(0, transparent), 0, 0x2c);
    out.words(x, y, w, h);
    out.bytes(0, minCodeSize);
    for (let at = 0; at < data.length; at += 255) {
      const block = data.subarray(at, at + 255);
      out.bytes(block.length);
      out.append(block);
    }
    out.bytes(0);
  };

  const needsClear = (next) => transparent !== -1
    && next.some((index, i) => index === transparent && shown[i] !== transparent);

  const difference = (base, next) => {
    let left = width;
    let top = height;
    let right = -1;
    let bottom = -1;
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        if (next[i] === base[i]) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = y;
      }
    }
    const area = right === -1
      ? { x: 0, y: 0, width: 1, height: 1 }
      : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
    const plain = new Uint8Array(area.width * area.height);
    const holes = transparent === -1 ? null : new Uint8Array(plain.length);
    for (let y = 0, to = 0; y < area.height; y++) {
      let from = (area.y + y) * width + area.x;
      for (let x = 0; x < area.width; x++, from++, to++) {
        plain[to] = next[from];
        if (holes) holes[to] = next[from] === base[from] ? transparent : next[from];
      }
    }
    const first = compress(area, plain);
    if (!holes) return first;
    const second = compress(area, holes);
    return second.data.length < first.data.length ? second : first;
  };

  return {
    add(indices, delay) {
      let frame;
      if (!pending) {
        frame = compress(full, indices);
      } else if (needsClear(indices)) {
        pending = { ...compress(full, shown), delay: pending.delay };
        writePending(CLEAR);
        frame = difference(new Uint8Array(shown.length).fill(transparent), indices);
      } else {
        writePending(KEEP);
        frame = difference(shown, indices);
      }
      pending = { ...frame, delay };
      shown.set(indices);
    },
    finish() {
      writePending(KEEP);
      out.bytes(0x3b);
      return out.result();
    },
  };
}

/**
 * LZW compression of table indices.
 */
function lzw(pixels, minCodeSize) {
  const out = createWriter();
  const clear = 1 << minCodeSize;
  const table = new Map();
  let codeSize = minCodeSize + 1;
  let next = clear + 2;
  let bits = 0;
  let bitCount = 0;
  const emit = (code) => {
    bits |= code << bitCount;
    for (bitCount += codeSize; bitCount >= 8; bitCount -= 8) {
      out.bytes(bits & 0xff);
      bits >>>= 8;
    }
  };
  emit(clear);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const key = (prefix << 8) | pixels[i];
    const code = table.get(key);
    if (code !== undefined) {
      prefix = code;
      continue;
    }
    emit(prefix);
    if (next === 4096) {
      emit(clear);
      table.clear();
      codeSize = minCodeSize + 1;
      next = clear + 2;
    } else {
      if (next >= 1 << codeSize) codeSize++;
      table.set(key, next++);
    }
    prefix = pixels[i];
  }
  emit(prefix);
  if (next >= 1 << codeSize && codeSize < 12) codeSize++;
  emit(clear + 1);
  if (bitCount > 0) out.bytes(bits & 0xff);
  return out.result();
}

/**
 * A byte buffer that grows as needed.
 */
function createWriter() {
  let buffer = new Uint8Array(1024);
  let length = 0;
  const reserve = (count) => {
    if (length + count <= buffer.length) return;
    const bigger = new Uint8Array(Math.max(buffer.length * 2, length + count));
    bigger.set(buffer.subarray(0, length));
    buffer = bigger;
  };
  const writer = {
    append(data) {
      reserve(data.length);
      buffer.set(data, length);
      length += data.length;
    },
    bytes(...values) {
      reserve(values.length);
      for (const value of values) buffer[length++] = value;
    },
    words(...values) {
      for (const value of values) writer.bytes(value & 0xff, value >> 8);
    },
    text(value) {
      writer.bytes(...Array.from(value, (c) => c.charCodeAt(0)));
    },
    result: () => buffer.slice(0, length),
  };
  return writer;
}
