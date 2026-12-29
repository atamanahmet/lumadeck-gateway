import { createButton } from "./button.js";
import { element } from "./element.js";

function fileButton(label, key, onFile) {
  const input = element("input");
  input.type = "file";
  input.accept = "image/jpeg,image/png";
  input.dataset.key = key;
  input.addEventListener("change", () => input.files[0] && onFile(input.files[0]));
  return element("label", "picker", element("span", "", label), input);
}

function choice({ name, image, deck, selected }, onPick) {
  const art = element("span", "album-art");
  if (image) {
    const picture = element("img");
    picture.src = image;
    picture.alt = "";
    art.append(picture);
  } else {
    art.textContent = "?";
  }
  const label = [selected ? "Shown" : "", deck ? "Deck" : ""].filter(Boolean).join(", ");
  const button = createButton({ label: "", name: selected ? "cover-choice selected" : "cover-choice", onClick: () => onPick(name) });
  button.append(art, element("span", "cover-state", label || "Use"));
  button.setAttribute("aria-label", `${name}${deck ? ", deck cover" : ""}`);
  button.setAttribute("aria-pressed", String(selected));
  button.dataset.key = `cover ${name}`;
  return element("li", "", button);
}

/**
 * The covers of an album with a tap to show one, and the file buttons. A button
 * without its action is left out.
 */
export function coverPicker({ items, note }, { onPick, onAdd, onReplace }) {
  const text = element("p", "cover-note", note);
  text.setAttribute("role", "status");
  return element("div", "cover-picker",
    element("h2", "", "Covers"),
    element("ul", "cover-list", ...items.map((item) => choice(item, onPick))),
    text,
    ...(onAdd ? [fileButton("Add a cover", "Add a cover", onAdd)] : []),
    ...(onReplace ? [fileButton("Change deck cover, for screen and all devices", "Change cover", onReplace)] : []));
}
