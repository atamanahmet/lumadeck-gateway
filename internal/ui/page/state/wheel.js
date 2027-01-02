const quiet = 500;

/**
 * Whether a box can still scroll down (delta above 0) or up. A pixel of rounding
 * does not count.
 */
export function canScroll({ scrollTop, clientHeight, scrollHeight }, delta) {
  return delta > 0 ? scrollTop + clientHeight < scrollHeight - 1 : scrollTop > 0;
}

/**
 * Tells for each wheel event whether it may turn the volume. After an event that
 * was used elsewhere, the wheel has to rest first.
 */
export function createWheelGesture() {
  let last = -Infinity;
  let taken = false;
  return (time, used) => {
    taken = used || (taken && time - last < quiet);
    last = time;
    return !taken;
  };
}

/**
 * The value some steps away, inside the limits.
 */
export const stepValue = (value, steps, { min, max, step }) => Math.min(max, Math.max(min, value + steps * step));
