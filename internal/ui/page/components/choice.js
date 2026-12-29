/**
 * A radio group that shows as a row of buttons.
 */
export function createChoice({ name, label, options, onPick, mark }) {
  const element = document.createElement("div");
  element.className = "choice";
  element.setAttribute("role", "radiogroup");
  element.setAttribute("aria-label", label);
  for (const [value, text] of options) {
    const option = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    input.value = value;
    input.addEventListener("change", () => onPick(value));
    const caption = document.createElement("span");
    caption.textContent = text;
    if (mark) {
      caption.prepend(mark(value));
    }
    option.append(input, caption);
    element.append(option);
  }

  function update(value, enabled) {
    for (const input of element.querySelectorAll("input")) {
      input.checked = input.value === value;
      input.disabled = !enabled;
    }
  }

  return { element, update };
}
