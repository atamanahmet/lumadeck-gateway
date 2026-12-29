import { createSection, createPage } from "../components/card.js";
import { confirmAction } from "../components/dialog.js";
import { element } from "../components/element.js";
import { createRows } from "../components/rows.js";
import { createUpload } from "../components/upload.js";

export function createGallery(actions) {
  const rows = createRows({ empty: "No animations yet. A user can add a GIF." });
  const upload = createUpload({
    label: "GIF file",
    hint: "GIF, up to 64 MiB. A large one is made smaller first. The screen takes up to 480 x 480 and 4 MiB after that. Long animations may be refused.",
    accept: "image/gif",
    multiple: false,
    onUpload: ([file], report) => actions.onUpload(file, report),
    attempt: actions.attempt,
  });
  const note = element("p");
  note.setAttribute("role", "status");
  const add = createSection({ title: "Add a GIF", name: "add-gif" }, upload.element);
  const animations = createSection({ title: "Animations", name: "animations" }, note, rows.element);
  const page = createPage("gallery", [add], [animations]);

  async function remove(name) {
    if (await confirmAction({ title: "Remove animation?", text: `${name} is removed from the deck.`, action: "Remove" })) {
      actions.onRemove(name);
    }
  }

  function items(view) {
    return view.animations?.map(({ name, image }) => {
      const used = name === view.selected;
      const list = used ? [] : [{ label: "Use", onClick: () => actions.onSelect(name) }];
      if (view.canRemove) {
        list.push({ label: "Remove", tone: "danger", onClick: () => remove(name) });
      }
      return { title: name, image, badge: used ? "In use" : "", actions: list };
    });
  }

  function update(view) {
    animations.hidden = !view.up;
    add.hidden = !view.up || !view.canUpload;
    if (note.textContent !== view.note) {
      note.textContent = view.note;
    }
    if (rows.update(items(view) ?? null)) {
      animations.querySelector("h2").focus();
    }
  }

  return { element: page, update };
}
