import { createSection } from "../components/card.js";
import { confirmAction } from "../components/dialog.js";
import { createRows } from "../components/rows.js";
import { createUpload } from "../components/upload.js";

/**
 * The animations of the screen: pick, remove and add.
 */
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
  const add = createSection({ title: "Add a GIF", name: "add-gif" }, upload.element);
  const animations = createSection({ title: "Animations", name: "animations" }, rows.element);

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
    if (rows.update(items(view) ?? null)) {
      animations.querySelector("h2").focus();
    }
  }

  return { side: [add], main: [animations], update };
}
