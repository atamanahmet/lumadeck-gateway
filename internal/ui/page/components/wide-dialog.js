import { createButton } from "./button.js";
import { element } from "./element.js";

let last = 0;

/**
 * Opens a large modal with a title and a close button. It is removed when it
 * closes.
 */
export function openWideDialog(title, ...children) {
  const heading = element("h2", "", title);
  heading.id = `wide-title-${++last}`;
  const close = createButton({ icon: "close", onClick: () => dialog.close() });
  close.setAttribute("aria-label", "Close");
  const dialog = element("dialog", "wide-dialog card", element("div", "wide-head", heading, close), ...children);
  dialog.setAttribute("aria-labelledby", heading.id);
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/**
 * Closes the dialog on a click outside its box. A drag that starts inside does
 * not close it.
 */
export function closeOnOutsideClick(dialog) {
  const outside = (event) => {
    const box = dialog.getBoundingClientRect();
    return event.target === dialog &&
      (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
  };
  let started = false;
  dialog.addEventListener("pointerdown", (event) => (started = outside(event)));
  dialog.addEventListener("click", (event) => started && outside(event) && dialog.close());
}
