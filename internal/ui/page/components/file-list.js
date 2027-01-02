import { icon } from "../icons.js";
import { endingOf } from "../state/upload-types.js";
import { sizeText } from "../state/storage.js";
import { createButton, setLabel } from "./button.js";
import { createCrumbs } from "./crumbs.js";
import { element } from "./element.js";

const songs = ["flac", "mp3", "wav", "ogg", "opus", "m4a", "aac"];
const megabyte = 1e6;

const iconOf = ({ dir, name }) => (dir ? "folder" : songs.includes(endingOf(name)) ? "note" : "file");

/**
 * The rows of one folder with checkboxes and a menu per row, and the actions for
 * the checked ones.
 */
export function createFileList({ onOpen, onToggle, onNewFolder, onRename, onMove, onDelete }) {
  let entries = [];
  let checked = [];
  let shown = "";
  const crumbs = createCrumbs(onOpen);
  const chosen = () => entries.filter(({ path }) => checked.includes(path));
  const create = createButton({ label: "New folder", icon: "plus", onClick: onNewFolder });
  const move = createButton({ label: "Move to", onClick: () => onMove(chosen()) });
  const remove = createButton({ label: "Delete", name: "danger", onClick: () => onDelete(chosen()) });
  const note = element("p", "file-note");
  note.setAttribute("role", "status");
  const list = element("ul", "file-list");

  function row(entry) {
    const box = element("input");
    box.type = "checkbox";
    box.value = entry.path;
    box.setAttribute("aria-label", `Select ${entry.name}`);
    box.addEventListener("change", () => onToggle(entry.path, box.checked));
    const name = element(entry.dir ? "button" : "span", "file-name", entry.name);
    if (entry.dir) {
      name.type = "button";
      name.addEventListener("click", () => onOpen(entry.path));
    }
    const menu = element("div", "file-menu",
      createButton({ label: "Rename", onClick: () => onRename(entry) }),
      createButton({ label: "Move to", onClick: () => onMove([entry]) }),
      createButton({ label: "Delete", name: "danger", onClick: () => onDelete([entry]) }));
    const more = createButton({ name: "file-more", icon: "more", onClick: () => showMenu(menu.hidden) });
    const showMenu = (on) => {
      menu.hidden = !on;
      more.setAttribute("aria-expanded", String(on));
    };
    showMenu(false);
    menu.addEventListener("click", () => showMenu(false));
    more.setAttribute("aria-label", `Actions for ${entry.name}`);
    const size = entry.dir ? "" : sizeText(entry.size, entry.size < megabyte ? "KB" : "MB");
    return element("li", "", element("label", "file-check", box), icon(iconOf(entry)), name,
      element("span", "file-size", size), more, menu);
  }

  function update(view) {
    crumbs.update(view.folder);
    note.textContent = view.note;
    entries = view.entries ?? [];
    checked = view.selected;
    const key = JSON.stringify(entries);
    if (key !== shown) {
      shown = key;
      list.replaceChildren(...entries.map(row));
    }
    for (const box of list.querySelectorAll("input")) {
      box.checked = checked.includes(box.value);
    }
    create.disabled = view.entries === null;
    move.disabled = remove.disabled = !checked.length;
    setLabel(move, checked.length ? `Move to (${checked.length})` : "Move to");
    setLabel(remove, checked.length ? `Delete (${checked.length})` : "Delete");
  }

  return { elements: [crumbs.element, element("div", "file-tools", create, move, remove), note, list], update };
}
