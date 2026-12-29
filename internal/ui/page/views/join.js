import { createButton } from "../components/button.js";

export function createJoin({ onAsk }) {
  const element = document.createElement("main");
  element.className = "join";
  const title = document.createElement("h1");
  title.textContent = "Join this deck";
  const form = document.createElement("form");
  const label = document.createElement("label");
  label.textContent = "Name of this device";
  const input = document.createElement("input");
  input.maxLength = 40;
  input.required = true;
  input.autocomplete = "off";
  label.append(input);
  const button = createButton({ label: "Ask to join", name: "join-ask", onClick: () => {} });
  button.type = "submit";
  form.append(label, button);
  const waiting = document.createElement("p");
  waiting.setAttribute("role", "status");
  element.append(title, form, waiting);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    onAsk(input.value);
  });

  function update(text) {
    waiting.textContent = text;
  }

  return { element, update };
}
