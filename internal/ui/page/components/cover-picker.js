import { createButton } from "./button.js";
import { element } from "./element.js";
import { createFileButton } from "./file-button.js";

const uploadingText = "Uploading cover…";

/**
 * A button that shows the upload it started, and takes no tap until it ends.
 */
function busyWhile(button, uploading) {
  button.disabled = uploading;
  return button;
}

function fileButton(label, key, onFile, uploading) {
  const button = createFileButton({ label: uploading ? uploadingText : label, accept: "image/jpeg,image/png", onPick: ([file]) => onFile(file) });
  button.dataset.key = key;
  return busyWhile(button, uploading);
}

function deleteButton(name, onDelete) {
  const button = createButton({ name: "cover-delete danger", icon: "close", onClick: () => onDelete(name) });
  button.setAttribute("aria-label", `Delete ${name}`);
  button.dataset.key = `delete ${name}`;
  return button;
}

function promoteButton(name, onPromote, uploading) {
  const button = createButton({ label: uploading ? uploadingText : "Set as deck cover", name: "cover-promote", onClick: () => onPromote(name) });
  button.dataset.key = `promote ${name}`;
  return busyWhile(button, uploading);
}

function choice({ name, image, deck, selected }, { onPick, onPromote, onDelete, uploading }) {
  const art = element("span", image === null ? "album-art skeleton" : "album-art");
  if (image) {
    const picture = element("img");
    picture.src = image;
    picture.alt = "";
    art.append(picture);
  } else if (image !== null) {
    art.textContent = "?";
  }
  const label = [selected ? "Shown" : "", deck ? "Deck" : ""].filter(Boolean).join(", ");
  const button = createButton({ label: "", name: selected ? "cover-choice selected" : "cover-choice", onClick: () => onPick(name) });
  button.append(art, element("span", "cover-state", label || "Use"));
  button.setAttribute("aria-label", `${name}${deck ? ", deck cover" : ""}`);
  button.setAttribute("aria-pressed", String(selected));
  button.dataset.key = `cover ${name}`;
  return element("li", "", button,
    ...(onPromote && image && !deck ? [promoteButton(name, onPromote, uploading(`promote ${name}`))] : []),
    ...(onDelete ? [deleteButton(name, onDelete)] : []));
}

/**
 * The covers of an album with a tap to show one, a delete mark and the file
 * buttons. A button without its action is left
 * out.
 */
export function coverPicker({ items, note, uploading }, { onPick, onAdd, onReplace, onPromote, onDelete, onFind }) {
  const text = element("p", "cover-note", note);
  text.setAttribute("role", "status");
  return element("div", "cover-picker",
    element("h2", "", "Covers"),
    element("ul", "cover-list", ...items.map((item) => choice(item, { onPick, onPromote, onDelete, uploading }))),
    text,
    ...(onFind ? [createButton({ label: "Find cover", onClick: onFind })] : []),
    ...(onAdd ? [fileButton("Add a cover", "Add a cover", onAdd, uploading("add"))] : []),
    ...(onReplace ? [fileButton("Change deck cover, for screen and all devices", "Change cover", onReplace, uploading("replace"))] : []));
}
