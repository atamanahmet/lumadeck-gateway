const lowest = 1;
const highest = 100;

/**
 * The maximum volume of the deck. Lowering is sent at once, raising only after
 * confirm(max) resolves true. current() is null on a player without a cap.
 * value() is what the marker shows.
 */
export function createVolumeCap({ current, send, confirm, onChange }) {
  let pending = null;
  let asking = false;

  async function request(wanted) {
    const now = current();
    const max = Math.min(highest, Math.max(lowest, Math.round(wanted)));
    if (asking || now === null || max === (pending ?? now)) {
      onChange();
      return;
    }
    pending = max;
    onChange();
    try {
      if (max > now) {
        asking = true;
        const allowed = await confirm(max);
        asking = false;
        if (!allowed) {
          return;
        }
      }
      await send(max);
    } finally {
      if (pending === max) {
        pending = null;
      }
      onChange();
    }
  }

  return { request, value: () => pending ?? current() };
}
