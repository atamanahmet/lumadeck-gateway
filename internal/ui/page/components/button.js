export function createButton({ label, name, onClick }) {
  const element = document.createElement("button");
  element.type = "button";
  element.className = `button ${name}`;
  element.textContent = label;
  element.addEventListener("click", onClick);
  return element;
}
