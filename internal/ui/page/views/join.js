import { createButton } from "../components/button.js";
import { createCard } from "../components/card.js";
import { element } from "../components/element.js";

export function createJoin({ onAsk }) {
  const input = element("input", "field-input");
  input.maxLength = 40;
  input.required = true;
  input.autocomplete = "off";
  const button = createButton({ label: "Ask to join", name: "primary", onClick: () => {} });
  button.type = "submit";
  const form = element("form", "", element("label", "", "Name of this device", input), button);
  const waiting = element("p");
  waiting.setAttribute("role", "status");
  const page = element("main", "join", createCard("join-card", element("h1", "", "Join this deck"), form, waiting));

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    onAsk(input.value);
  });

  function update(text) {
    waiting.textContent = text;
  }

  return { element: page, update };
}
