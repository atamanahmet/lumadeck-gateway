import { createSection } from "../components/card.js";
import { createChoice } from "../components/choice.js";
import { element } from "../components/element.js";

const modes = [["auto", "Automatic"], ["now_playing", "Now playing"], ["animation", "Animation"], ["off", "Off"]];

/**
 * What the screen shows now and its mode.
 */
export function createPanel(actions) {
  const mode = createChoice({ name: "mode", label: "Screen mode", options: modes, onPick: actions.onMode });
  const note = element("p");
  note.setAttribute("role", "status");
  const preview = element("img", "thumbnail");
  const none = element("p", "", "No picture of an animation to show.");
  const side = [createSection({ title: "On the display", name: "preview" }, preview, none)];
  const main = [createSection({ title: "Mode", name: "mode" }, mode.element, note)];

  function update(view) {
    mode.update(view.mode, view.up);
    if (note.textContent !== view.note) {
      note.textContent = view.note;
    }
    const selected = view.animations?.find(({ name }) => name === view.selected);
    preview.hidden = !selected?.image;
    none.hidden = !preview.hidden;
    if (selected?.image && preview.getAttribute("src") !== selected.image) {
      preview.src = selected.image;
      preview.alt = `First frame of ${selected.name}`;
    }
  }

  return { side, main, update };
}
