import { icon } from "../icons.js";
import { element } from "./element.js";

/**
 * Shows the album upload over a nav key. The label stays under it, so the key
 * keeps its size. A failure stays until seen() is called.
 */
export function createUploadIndicator(host, { onOpen }) {
  const name = host.textContent;
  const text = element("span");
  const line = element("span", "upload-line");
  const mark = element("span", "upload-mark", icon("download"), text, line);
  mark.setAttribute("aria-hidden", "true");
  let state = null;

  host.addEventListener("click", () => state && onOpen());

  function update(next) {
    state = next;
    host.classList.toggle("uploading", state !== null && !state.failed);
    host.classList.toggle("upload-failed", Boolean(state?.failed));
    if (!state) {
      mark.remove();
      host.removeAttribute("aria-label");
      return;
    }
    const percent = state.failed ? 0 : state.percent;
    text.textContent = state.failed ? "!" : `${percent}%`;
    line.style.setProperty("--done", `${percent}%`);
    host.setAttribute("aria-label", state.failed ? `${name}, upload failed` : `${name}, uploading ${percent}%`);
    if (!mark.isConnected) {
      host.append(mark);
    }
  }

  function seen() {
    if (state?.failed) {
      update(null);
    }
  }

  return { update, seen };
}
