import { createButton } from "./button.js";
import { element } from "./element.js";

/**
 * A button that opens the file dialog. The value is cleared so the same files
 * can be picked again.
 */
export function createFileButton({ label, accept, multiple = false, onPick }) {
  const input = element("input");
  input.type = "file";
  input.accept = accept;
  input.multiple = multiple;
  input.addEventListener("change", () => {
    const files = Array.from(input.files);
    input.value = "";
    if (files.length) {
      onPick(files);
    }
  });
  return createButton({ label, onClick: () => input.click() });
}
