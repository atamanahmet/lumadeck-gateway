import { createButton } from "./button.js";
import { confirmAction } from "./dialog.js";

/**
 * Asks an admin to answer the device that wants to join.
 */
export function createRequest({ onAccept, onReject }) {
  const element = document.createElement("div");
  element.className = "request card";
  const text = document.createElement("p");
  text.setAttribute("role", "status");
  const buttons = document.createElement("div");
  buttons.className = "button-row";
  let number = "";

  for (const role of ["guest", "user", "admin"]) {
    const onClick = async () => {
      const asked = number;
      const question = { title: "Accept as admin?", text: "An admin has full control of the Pi.", action: "Accept as admin" };
      if (role !== "admin" || await confirmAction(question)) {
        onAccept(asked, role);
      }
    };
    const button = createButton({ label: role[0].toUpperCase() + role.slice(1), name: `accept-${role}`, onClick });
    button.setAttribute("aria-label", `Accept as ${role}`);
    buttons.append(button);
  }
  buttons.append(createButton({ label: "Reject", name: "reject", onClick: () => onReject(number) }));
  element.append(text, buttons);

  /**
   * Writes only for a new request, so a screen reader does not repeat itself.
   */
  function update(request) {
    element.hidden = !request;
    if (request && request.number !== number) {
      text.textContent = `${request.name}, number ${request.number}, asks to join. If it shows the same number, accept it as:`;
    }
    number = request?.number ?? "";
  }

  return { element, update };
}
