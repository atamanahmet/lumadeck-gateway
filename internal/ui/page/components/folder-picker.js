import { createButton } from "./button.js";
import { createCrumbs } from "./crumbs.js";
import { element } from "./element.js";
import { openWideDialog } from "./wide-dialog.js";

/**
 * Asks for a target folder. The moved items and their own folder cannot be
 * picked. Resolves the path, or null when closed.
 */
export function askFolder({ list, moved, from }) {
  return new Promise((resolve) => {
    let folder = from;
    let picked = null;
    const crumbs = createCrumbs(open);
    const note = element("p", "picker-note");
    note.setAttribute("role", "status");
    const folders = element("div", "picker-folders");
    const move = createButton({ label: "Move here", name: "primary", onClick: () => {
      picked = folder;
      dialog.close();
    } });
    const dialog = openWideDialog("Move to", crumbs.element, note, folders, move);
    dialog.addEventListener("close", () => resolve(picked));

    async function open(next) {
      folder = next;
      crumbs.update(folder);
      folders.replaceChildren();
      note.textContent = "Loading";
      move.disabled = true;
      try {
        const entries = await list(next);
        if (folder !== next) {
          return;
        }
        const names = entries.filter((entry) => entry.dir).map((entry) => (next ? `${next}/${entry.name}` : entry.name))
          .filter((path) => !moved.includes(path));
        folders.replaceChildren(...names.map((path) =>
          createButton({ label: path.slice(path.lastIndexOf("/") + 1), icon: "folder", onClick: () => open(path) })));
        note.textContent = names.length ? "" : "No folders here.";
        move.disabled = next === from;
      } catch (error) {
        if (folder === next) {
          note.textContent = error.message;
        }
      }
    }

    open(from);
  });
}
