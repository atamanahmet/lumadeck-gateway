import { createButton } from "./button.js";
import { element } from "./element.js";

/**
 * Asks before an action that deletes or stops something. Resolves true when the
 * user confirms, false on Cancel or Escape.
 */
export function confirmAction({ title, text, action }) {
  const heading = element("h2", "", title);
  heading.id = "dialog-title";
  const cancel = createButton({ label: "Cancel", onClick: () => dialog.close() });
  const accept = createButton({ label: action, name: "danger", onClick: () => dialog.close("yes") });
  const dialog = element("dialog", "dialog card",
    heading, element("p", "", text), element("div", "dialog-buttons", cancel, accept));
  dialog.setAttribute("aria-labelledby", heading.id);
  cancel.autofocus = true;
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "yes");
    });
  });
}
