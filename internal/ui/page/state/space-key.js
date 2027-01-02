const toggles = { playing: "pause", loading: "pause", paused: "resume" };

/**
 * What this key press does to the song: "pause", "resume", or null when the key
 * keeps its normal effect. blocked is true while the key belongs to something
 * else on the page.
 */
export function spaceToggle({ key, ctrlKey, metaKey, altKey, shiftKey, defaultPrevented }, { status, blocked }) {
  if (key !== " " || ctrlKey || metaKey || altKey || shiftKey || defaultPrevented || blocked) {
    return null;
  }
  return toggles[status] ?? null;
}
