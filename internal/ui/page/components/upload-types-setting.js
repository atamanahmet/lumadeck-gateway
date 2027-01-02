import { switchedTypes } from "../state/upload-types.js";
import { createButton } from "./button.js";
import { element } from "./element.js";

/**
 * A switch per common type, and removable chips for added ones.
 */
export function createUploadTypesSetting({ onChange }) {
  let types = [];
  const without = (type) => types.filter((each) => each !== type);

  const switches = switchedTypes.map((type) => {
    const input = element("input");
    input.type = "checkbox";
    input.setAttribute("role", "switch");
    input.addEventListener("change", () => onChange(input.checked ? [...types, type] : without(type)));
    return { type, input, node: element("label", "type-switch", input, element("span", "", type)) };
  });
  const chips = element("div", "type-chips");
  const field = element("input", "field-input");
  field.maxLength = 10;
  field.autocapitalize = "none";
  field.autocomplete = "off";
  const add = createButton({ label: "Add", onClick: () => {} });
  add.type = "submit";
  const form = element("form", "type-add", element("label", "", "Another type, without dot", field), add);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const type = field.value.trim().toLowerCase();
    field.value = "";
    if (type && !types.includes(type)) {
      onChange([...types, type]);
    }
  });
  const note = element("p", "type-note");
  note.setAttribute("role", "alert");

  function chip(type) {
    const button = createButton({ label: `${type}, stored only, not played`, icon: "close", onClick: () => onChange(without(type)) });
    button.setAttribute("aria-label", `Remove ${type}, stored only, not played`);
    return button;
  }

  function update(view) {
    types = view.types ?? [];
    const locked = view.types === null || view.saving;
    for (const { type, input } of switches) {
      input.checked = types.includes(type);
      input.disabled = locked;
    }
    chips.replaceChildren(...types.filter((type) => !switchedTypes.includes(type)).map(chip));
    for (const control of [field, add, ...chips.children]) {
      control.disabled = locked;
    }
    note.textContent = view.types === null ? "The list could not be read. The gateway may need an update." : view.note;
  }

  return { elements: [element("div", "type-switches", ...switches.map(({ node }) => node)), chips, form, note], update };
}
