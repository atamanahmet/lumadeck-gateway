import { createButton } from "./button.js";

export function createUpload({ label, hint, accept, multiple, onUpload, attempt }) {
  const element = document.createElement("form");
  element.className = "upload";
  const caption = document.createElement("label");
  caption.textContent = label;
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.multiple = multiple;
  input.required = true;
  if (hint) {
    const limits = document.createElement("span");
    limits.className = "upload-hint";
    limits.textContent = hint;
    caption.append(limits);
  }
  caption.append(input);
  const button = createButton({ label: "Upload", name: "upload-send primary", onClick: () => {} });
  button.type = "submit";
  const progress = document.createElement("p");
  progress.setAttribute("role", "status");
  element.append(caption, button, progress);

  const report = (text) => {
    progress.textContent = text;
  };

  element.addEventListener("submit", (event) => {
    event.preventDefault();
    button.disabled = true;
    attempt(async () => {
      try {
        await onUpload(Array.from(input.files), report);
        report("Uploaded");
        element.reset();
      } catch (error) {
        report("");
        throw error;
      } finally {
        button.disabled = false;
      }
    });
  });

  return { element };
}
