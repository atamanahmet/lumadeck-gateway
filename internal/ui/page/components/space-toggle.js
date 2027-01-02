import { spaceToggle } from "../state/space-key.js";

const usesSpace = ["input", "textarea", "select", "button", "a[href]", "summary", "[contenteditable]:not([contenteditable=false])",
  ...["button", "link", "switch", "tab", "slider", "checkbox", "radio", "menuitem", "option", "combobox", "textbox"]
    .map((role) => `[role=${role}]`)].join();
const popups = "dialog[open], .full-text:not([hidden])";

/**
 * Space pauses and resumes. Holding it toggles once and does not scroll.
 */
export function createSpaceToggle({ status, onPause, onResume }) {
  document.addEventListener("keydown", (event) => {
    const blocked = document.hidden || Boolean(event.target.closest(usesSpace) || document.querySelector(popups));
    const action = spaceToggle(event, { status: status(), blocked });
    if (!action) {
      return;
    }
    event.preventDefault();
    if (!event.repeat) {
      (action === "pause" ? onPause : onResume)();
    }
  });
}
