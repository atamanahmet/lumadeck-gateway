import { offsetLimit, offsetStep, offsetText } from "../state/lyrics-offset.js";
import { createSongShift, shiftLimit } from "../state/lyrics-shift.js";
import { createLinePicker, createPositionClock } from "../state/lyrics.js";
import { createButton } from "./button.js";
import { element } from "./element.js";
import { closeOnOutsideClick, openWideDialog } from "./wide-dialog.js";

const tick = 200;
const pauseMark = "\u266a";

/**
 * The modal with the lyrics of the playing song. It asks once per song, scrolls
 * to keep the current line from going below the middle and seeks to a tapped line.
 */
export function openLyrics({ load, shift, onSeek, onOffset, onClose }) {
  const song = element("p", "lyrics-song");
  const status = element("p", "lyrics-status");
  status.setAttribute("role", "status");
  const list = element("ol", "lyrics-lines");
  const value = element("output", "lyrics-offset-value");
  const key = (label, text, onClick) => {
    const button = createButton({ label: text, onClick });
    button.setAttribute("aria-label", label);
    return button;
  };
  const group = (label, visible, ...children) => {
    const box = element("div", "lyrics-offset", element("span", "lyrics-offset-name", visible), ...children);
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", label);
    return box;
  };
  const earlier = key("Show the next line earlier", "\u2212", () => onOffset(offset - offsetStep));
  const later = key("Show the next line later", "+", () => onOffset(offset + offsetStep));
  const timing = group("Timing on this device", "This device", earlier, value, later);
  const songValue = element("output", "lyrics-offset-value");
  const songEarlier = key("This song: show the next line earlier", "\u2212", () => songShift.step(-1));
  const songLater = key("This song: show the next line later", "+", () => songShift.step(1));
  const reset = key("Reset the timing of this song", "Reset", () => songShift.reset());
  reset.classList.add("lyrics-reset");
  const songTiming = group("Timing of this song", "This song", songEarlier, songValue, songLater, reset);
  const help = element("p", "field", "Negative: the next line shows earlier.");
  const dialog = openWideDialog("Lyrics", element("div", "lyrics", song, status, list, element("div", "lyrics-timing", songTiming, timing), help));
  closeOnOutsideClick(dialog);
  const clock = createPositionClock();
  const picker = createLinePicker();
  let offset = 0;
  let path;
  let lines = [];
  let current = -1;
  let seekable = false;
  let admin = false;
  const songShift = createSongShift(shift, (found) => {
    status.textContent = "";
    render(found);
  }, (error) => (status.textContent = error.message));

  function showTiming() {
    const ms = songShift.value();
    songTiming.hidden = !admin || ms === null;
    if (ms !== null) {
      songValue.textContent = offsetText(ms);
      songEarlier.disabled = ms <= -shiftLimit;
      songLater.disabled = ms >= shiftLimit;
      reset.disabled = ms === 0;
    }
  }

  /**
   * Puts these lines in place of the shown ones and lights the current one.
   */
  function render(found) {
    lines = found;
    current = -1;
    picker.clear();
    list.replaceChildren(...lines.map(lineRow));
    showTiming();
    follow();
  }

  function follow() {
    const next = picker.pick(lines, clock.read(), offset);
    if (next === current) {
      return;
    }
    list.children[current]?.firstChild.removeAttribute("aria-current");
    const jumped = current < 0 || next !== current + 1;
    current = next;
    const row = list.children[current];
    row?.firstChild.setAttribute("aria-current", "true");
    const top = row ? row.offsetTop - (list.clientHeight - row.offsetHeight) / 2 : 0;
    list.scrollTo({ top, behavior: jumped ? "instant" : "auto" });
  }

  function lineRow({ ms, text }, index) {
    const button = element("button", "lyrics-line", text || pauseMark);
    button.type = "button";
    button.disabled = !seekable;
    button.addEventListener("click", () => {
      clock.forget();
      picker.tap(lines, index, offset);
      onSeek(ms);
    });
    return element("li", "", button);
  }

  async function show(wanted) {
    path = wanted;
    songShift.load(wanted, null);
    render([]);
    status.textContent = path ? "Loading lyrics" : "Nothing is playing.";
    if (!path) {
      return;
    }
    try {
      const found = await load(wanted);
      if (path !== wanted) {
        return;
      }
      songShift.load(wanted, found);
      status.textContent = found.lines.length ? "" : "No lyrics for this song.";
      render(found.lines);
    } catch (error) {
      if (path === wanted) {
        status.textContent = error.message;
      }
    }
  }

  const timer = setInterval(follow, tick);
  dialog.addEventListener("close", () => {
    clearInterval(timer);
    onClose();
  });

  function update({ path: playing, title, position, counting, canSeek, canShift, offsetMs }) {
    offset = offsetMs;
    admin = canShift;
    showTiming();
    value.textContent = offsetText(offset);
    earlier.disabled = offset <= -offsetLimit;
    later.disabled = offset >= offsetLimit;
    if (canSeek !== seekable) {
      seekable = canSeek;
      for (const button of list.querySelectorAll("button")) {
        button.disabled = !seekable;
      }
    }
    song.textContent = title;
    clock.set(position, counting);
    if (playing !== path) {
      show(playing);
    }
    follow();
  }

  return { update };
}
