import { createChoice } from "../components/choice.js";
import { createSection } from "../components/section.js";

const modes = [["auto", "Automatic"], ["now_playing", "Now playing"], ["animation", "Animation"], ["off", "Off"]];

export function createPanel(actions) {
  const element = document.createElement("main");
  element.className = "panel page";
  const mode = createChoice({ name: "mode", label: "Screen mode", options: modes, onPick: actions.onMode });
  const note = document.createElement("p");
  note.setAttribute("role", "status");
  const preview = document.createElement("img");
  preview.className = "thumbnail";
  element.append(createSection({ title: "Screen", name: "mode" }, mode.element, note, preview));

  function update(view) {
    mode.update(view.mode, view.up);
    if (note.textContent !== view.note) {
      note.textContent = view.note;
    }
    const selected = view.animations?.find(({ name }) => name === view.selected);
    preview.hidden = !selected?.image;
    if (selected?.image && preview.getAttribute("src") !== selected.image) {
      preview.src = selected.image;
      preview.alt = `First frame of ${selected.name}`;
    }
  }

  return { element, update };
}
