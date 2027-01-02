export const shiftStep = 500;
export const shiftLimit = 10000;

/**
 * The timing shift of one song, kept on the deck. One request runs at a time and
 * a reply for a song that has since changed is dropped. ms is null while there
 * is nothing to shift.
 */
export function createSongShift(send, onReply, onError) {
  let path;
  let ms = null;
  let busy = false;

  /**
   * reply is what lyrics.get answered, without shift_ms on an old player.
   */
  function load(next, reply) {
    path = next;
    ms = reply?.lines.length ? (reply.shift_ms ?? null) : null;
  }

  async function set(wanted) {
    if (busy || ms === null) {
      return;
    }
    const asked = path;
    busy = true;
    try {
      const reply = await send(asked, Math.min(shiftLimit, Math.max(-shiftLimit, wanted)));
      if (path === asked) {
        load(asked, reply);
        onReply(reply.lines);
      }
    } catch (error) {
      if (path === asked) {
        onError(error);
      }
    }
    busy = false;
  }

  return { load, set, step: (direction) => set(ms + direction * shiftStep), reset: () => set(0), value: () => ms };
}
