import { clock } from "../state/clock.js";

export function createTracks({ onPick }) {
  const element = document.createElement("ol");
  element.className = "tracks";
  let shown = "";
  let current = null;

  /**
   * Scrolls only a list with its own scroll, so a phone page does not jump.
   */
  const reveal = () => element.scrollHeight > element.clientHeight
    && element.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  new ResizeObserver(reveal).observe(element);

  function row(track) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "track";
    button.dataset.number = track.number;
    for (const text of [track.number, track.title, ""]) {
      const cell = document.createElement("span");
      cell.textContent = text;
      button.append(cell);
    }
    button.addEventListener("click", () => onPick(track.number));
    item.append(button);
    return item;
  }

  /**
   * Builds the list again only for other tracks, which keeps focus and scroll.
   */
  function update({ tracks, track, elapsed }) {
    const key = JSON.stringify(tracks);
    if (key !== shown) {
      shown = key;
      current = null;
      element.replaceChildren(...tracks.map(row));
    }
    const buttons = element.querySelectorAll(".track");
    for (const [index, button] of buttons.entries()) {
      const { number, length_ms } = tracks[index];
      const playing = number === track;
      button.setAttribute("aria-current", String(playing));
      button.lastChild.textContent = playing ? `${clock(elapsed)} / ${clock(length_ms)}` : clock(length_ms);
    }
    if (current !== track) {
      current = track;
      reveal();
    }
  }

  return { element, update };
}
