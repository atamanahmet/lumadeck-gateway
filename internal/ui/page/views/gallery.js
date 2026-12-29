import { createRows } from "../components/rows.js";
import { createSection } from "../components/section.js";
import { createUpload } from "../components/upload.js";

export function createGallery(actions) {
  const element = document.createElement("main");
  element.className = "gallery page";
  const rows = createRows({ empty: "No animations yet. A user can add a GIF." });
  const upload = createUpload({
    label: "Add a GIF",
    hint: "GIF, up to 480 x 480, 4 MiB. Long animations may be refused.",
    accept: "image/gif",
    multiple: false,
    onUpload: ([file], report) => actions.onUpload(file, report),
    attempt: actions.attempt,
  });
  const note = document.createElement("p");
  note.setAttribute("role", "status");
  const animations = createSection({ title: "Animations", name: "animations" }, note, rows.element, upload.element);
  element.append(animations);

  function items(view) {
    return view.animations?.map(({ name, image }) => {
      const used = name === view.selected;
      const list = [{ label: used ? "In use" : "Use", current: used, onClick: () => actions.onSelect(name) }];
      if (view.canRemove) {
        const onClick = () => confirm(`Remove ${name}?`) && actions.onRemove(name);
        list.push({ label: "Remove", onClick });
      }
      return { title: name, image, actions: list };
    });
  }

  function update(view) {
    animations.hidden = !view.up;
    if (note.textContent !== view.note) {
      note.textContent = view.note;
    }
    upload.element.hidden = !view.canUpload;
    if (rows.update(items(view) ?? null)) {
      animations.querySelector("h2").focus();
    }
  }

  return { element, update };
}
