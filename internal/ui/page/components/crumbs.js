import { element } from "./element.js";

/**
 * The path of a folder, each part opens it. The music folder is first.
 */
export function createCrumbs(onOpen) {
  const node = element("nav", "crumbs");
  node.setAttribute("aria-label", "Folder path");

  function crumb(name, path, current) {
    const button = element("button", "crumb", name);
    button.type = "button";
    if (current) {
      button.setAttribute("aria-current", "page");
    }
    button.addEventListener("click", () => onOpen(path));
    return button;
  }

  function update(folder) {
    const parts = folder ? folder.split("/") : [];
    node.replaceChildren(crumb("Music", "", !parts.length),
      ...parts.map((part, index) => crumb(part, parts.slice(0, index + 1).join("/"), index === parts.length - 1)));
  }

  return { element: node, update };
}
