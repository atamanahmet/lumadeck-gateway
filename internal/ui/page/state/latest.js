/**
 * Keeps at most one send running. Values set meanwhile are dropped but the
 * newest, which is sent next. send must not reject. value() is what the deck
 * does not have yet, or null.
 */
export function createLatest(send, onSettled) {
  let wanted = null;
  let running = false;

  async function drain() {
    running = true;
    while (wanted !== null) {
      const value = wanted;
      await send(value);
      if (wanted === value) {
        wanted = null;
      }
    }
    running = false;
    onSettled();
  }

  function set(value) {
    wanted = value;
    if (!running) {
      drain();
    }
  }

  return { set, value: () => wanted };
}
