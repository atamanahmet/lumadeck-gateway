/**
 * Makes an area average resize from one size to a smaller one, for packed RGBA pictures.
 * A target pixel is transparent when more than half of its area is transparent.
 */
export function createResizer(width, height, targetWidth, targetHeight) {
  const columns = spans(width, targetWidth);
  const rows = spans(height, targetHeight);
  const area = width * height;
  const out = new Uint32Array(targetWidth * targetHeight);
  return (source) => {
    let to = 0;
    for (const row of rows) {
      for (const column of columns) {
        let red = 0;
        let green = 0;
        let blue = 0;
        let solid = 0;
        for (let j = 0; j < row.weights.length; j++) {
          const line = (row.start + j) * width + column.start;
          for (let i = 0; i < column.weights.length; i++) {
            const pixel = source[line + i];
            if (pixel === 0) continue;
            const weight = row.weights[j] * column.weights[i];
            red += (pixel & 0xff) * weight;
            green += ((pixel >>> 8) & 0xff) * weight;
            blue += ((pixel >>> 16) & 0xff) * weight;
            solid += weight;
          }
        }
        out[to++] = solid * 2 < area
          ? 0
          : (Math.round(red / solid) | (Math.round(green / solid) << 8) | (Math.round(blue / solid) << 16) | 0xff000000) >>> 0;
      }
    }
    return out;
  };
}

/**
 * For each target position, the first source position and how much each one covers.
 */
function spans(size, target) {
  return Array.from({ length: target }, (_, i) => {
    const from = i * size;
    const to = from + size;
    const start = Math.floor(from / target);
    const weights = [];
    for (let x = start; x * target < to; x++) {
      weights.push(Math.min(to, (x + 1) * target) - Math.max(from, x * target));
    }
    return { start, weights };
  });
}
