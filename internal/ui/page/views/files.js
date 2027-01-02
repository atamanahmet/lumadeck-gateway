import { createSection } from "../components/card.js";
import { askText, confirmAction } from "../components/dialog.js";
import { createFileList } from "../components/file-list.js";
import { askFolder } from "../components/folder-picker.js";
import { endingChanged, parentOf, stemLength } from "../state/file-browser.js";

function deleteText(entries) {
  const names = entries.map(({ name, dir }) => (dir ? `${name} (folder and everything in it)` : name));
  return `${names.join(", ")}. This is permanent.`;
}

/**
 * The Files section: asks before each change and hands it to the browser.
 */
export function createFilesView(browser) {
  async function newFolder() {
    const name = await askText({ title: "New folder", label: "Folder name", action: "Create" });
    if (name) {
      await browser.mkdir(name);
    }
  }

  async function rename({ path, name, dir }) {
    const next = await askText({ title: "Rename", label: "New name", action: "Rename", value: name, selected: stemLength(name, dir) });
    if (!next || next === name) {
      return;
    }
    if (dir || !endingChanged(name, next)
      || await confirmAction({ title: "Change the ending?", text: `${name} becomes ${next}. It may not play after that.`, action: "Change" })) {
      await browser.rename(path, next);
    }
  }

  async function move(entries) {
    const moved = entries.map(({ path }) => path);
    const to = await askFolder({ list: browser.list, moved, from: parentOf(moved[0]) });
    if (to !== null) {
      await browser.move(moved, to);
    }
  }

  async function remove(entries) {
    const title = entries.length === 1 ? `Delete ${entries[0].name}?` : `Delete ${entries.length} items?`;
    if (await confirmAction({ title, text: deleteText(entries), action: "Delete" })) {
      await browser.remove(entries.map(({ path }) => path));
    }
  }

  const list = createFileList({ onOpen: browser.open, onToggle: browser.toggle, onNewFolder: newFolder,
    onRename: rename, onMove: move, onDelete: remove });

  return { element: createSection({ title: "Files", name: "files" }, ...list.elements), update: list.update };
}
