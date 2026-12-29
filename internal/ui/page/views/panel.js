import { createChoice } from "../components/choice.js";
import { createRows } from "../components/rows.js";
import { createSection } from "../components/section.js";
import { createUpload } from "../components/upload.js";

const modes = [["auto", "Automatic"], ["now_playing", "Now playing"], ["animation", "Animation"], ["off", "Off"]];

export function createPanel(actions) {
  const element = document.createElement("main");
  element.className = "panel page";
  const mode = createChoice({ name: "mode", label: "Screen mode", options: modes, onPick: actions.onMode });
  const rows = createRows({ empty: "No animations yet. A user can add a GIF." });
  const upload = createUpload({
    label: "Add a GIF",
    accept: "image/gif",
    multiple: false,
    onUpload: ([file], report) => actions.onUpload(file, report),
    attempt: actions.attempt,
  });
  const animations = createSection({ title: "Animations", name: "animations" }, rows.element, upload.element);
  element.append(createSection({ title: "Screen", name: "mode" }, mode.element), animations);

  function items(view) {
    return view.animations?.map(({ name }) => {
      const used = name === view.selected;
      const list = [{ label: used ? "In use" : "Use", current: used, onClick: () => actions.onSelect(name) }];
      if (view.canRemove) {
        const onClick = () => confirm(`Remove ${name}?`) && actions.onRemove(name);
        list.push({ label: "Remove", onClick });
      }
      return { title: name, actions: list };
    });
  }

  function update(view) {
    mode.update(view.mode, view.up);
    animations.hidden = !view.up;
    upload.element.hidden = !view.canUpload;
    if (rows.update(items(view) ?? null)) {
      animations.querySelector("h2").focus();
    }
  }

  return { element, update };
}
