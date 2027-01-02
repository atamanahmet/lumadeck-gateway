const notchPixels = 30;
const linePixels = 40;

/**
 * Turns wheel events into steps of 1 up, -1 down or 0. A mouse notch is one
 * event of one step, the small events of a touchpad are added up first.
 */
export function createNotches() {
  let rest = 0;
  return ({ deltaY, deltaMode }) => {
    const moved = deltaMode ? deltaY * linePixels : deltaY;
    rest = Math.sign(moved) === Math.sign(rest) ? rest + moved : moved;
    if (Math.abs(rest) < notchPixels) {
      return 0;
    }
    const step = -Math.sign(rest);
    rest = 0;
    return step;
  };
}
