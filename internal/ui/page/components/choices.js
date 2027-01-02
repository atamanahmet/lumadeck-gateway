import { element } from "./element.js";

/**
 * A titled set of radio buttons. options are [value, text, disabled].
 */
export function createChoices(title, options, onChange) {
  const inputs = options.map(([value, , disabled]) => {
    const input = element("input");
    input.type = "radio";
    input.name = title;
    input.value = value;
    input.disabled = Boolean(disabled);
    input.addEventListener("change", () => onChange?.(value));
    return input;
  });
  const node = element("fieldset", "choices", element("legend", "", title),
    ...inputs.map((input, index) => element("label", "choice-line", input, element("span", "", options[index][1]))));
  return {
    element: node,
    value: () => inputs.find((input) => input.checked)?.value,
    select: (value) => inputs.forEach((input) => (input.checked = input.value === value)),
  };
}
