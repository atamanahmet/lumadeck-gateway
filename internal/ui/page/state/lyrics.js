const seekSlack = 1000;

/**
 * The index of the line at ms, -1 before the first one.
 */
export const lineAt = (lines, ms) => lines.findLastIndex((line) => line.ms <= ms);

/**
 * The position between the events of the player. It counts on from the last
 * reported one, and only while counting.
 */
export function createPositionClock(now = () => performance.now()) {
  let position = 0;
  let counting = false;
  let since = 0;

  return {
    set(next, running) {
      if (next !== position || running !== counting) {
        position = next;
        counting = running;
        since = now();
      }
    },
    forget() {
      position = NaN;
    },
    read: () => (counting ? position + now() - since : position),
  };
}

/**
 * Picks the lit line, the one at position minus offset. A tapped line stays lit
 * until the timing moves past it, so it lights up at once with any offset.
 */
export function createLinePicker() {
  let tapped = null;

  function tap(lines, index, offset) {
    tapped = { index, ms: lines[index].ms, last: Math.max(index, lineAt(lines, lines[index].ms - offset)) };
  }

  function pick(lines, position, offset) {
    const computed = lineAt(lines, position - offset);
    if (tapped && (computed > tapped.last || position < tapped.ms - seekSlack)) {
      tapped = null;
    }
    return tapped ? tapped.index : computed;
  }

  return { tap, pick, clear: () => (tapped = null) };
}
