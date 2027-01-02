export const unzoomed = { scale: 1, x: 0, y: 0 };
export const zoomStep = 1.25;
const most = 4;

/**
 * Zooms by factor and keeps the point under the pointer in place. The point is
 * counted from the middle of the view. At scale 1 the page is centred again.
 */
export function zoomAt({ scale, x, y }, factor, point = { x: 0, y: 0 }) {
  const next = Math.min(most, Math.max(1, scale * factor));
  if (next === 1) {
    return unzoomed;
  }
  const ratio = next / scale;
  return { scale: next, x: point.x - (point.x - x) * ratio, y: point.y - (point.y - y) * ratio };
}
