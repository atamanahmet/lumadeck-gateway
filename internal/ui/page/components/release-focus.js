/**
 * Drops the focus a mouse or touch press left on a control inside area, so keys
 * do not press it again. Focus set by the keyboard stays.
 */
export function releaseFocusAfterPointer(area) {
  let pressed = false;
  area.addEventListener("pointerdown", () => (pressed = true));

  function release() {
    const focused = document.activeElement;
    if (!pressed || !area.contains(focused)) {
      pressed = false;
      return;
    }
    pressed = false;
    if (focused.matches("input[type=range]")) {
      setTimeout(() => focused.blur());
    } else {
      focused.blur();
    }
  }

  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
}
