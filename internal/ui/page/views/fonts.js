import { createButton } from "../components/button.js";
import { createSection } from "../components/card.js";
import { confirmAction } from "../components/dialog.js";
import { element } from "../components/element.js";
import { familyOf } from "../state/fonts.js";

const sample = "AaBbCc 0123456789 ÀÉÎÕÜ çğıñøşß";
const uses = [["heading", "Headings"], ["body", "Text"]];

/**
 * The fonts tab: upload, pick one font for headings and one for text, delete.
 */
export function createFontsView(fonts) {
  const input = element("input", "file-input");
  input.type = "file";
  input.accept = ".woff2,.woff,.ttf,.otf";
  const message = element("p", "font-message");
  message.setAttribute("role", "alert");

  const picks = uses.map(([role, label]) => {
    const select = element("select", "field-input");
    select.addEventListener("change", () => fonts.choose(role, select.value));
    return [role, select, element("label", "", label, select)];
  });
  const reset = createButton({ label: "Reset to System", onClick: fonts.reset });
  const list = element("ul", "font-list");
  let drawn = "";

  /**
   * Shows a refused file or a failed delete in the card.
   */
  async function guard(action) {
    message.textContent = "";
    try {
      await action();
    } catch (error) {
      message.textContent = error.message;
    }
  }

  input.addEventListener("change", () => {
    const [file] = input.files;
    if (file) {
      guard(() => fonts.add(file));
    }
    input.value = "";
  });

  async function remove({ id, name }) {
    if (await confirmAction({ title: "Delete font?", text: `${name} is deleted from this device.`, action: "Delete" })) {
      await guard(() => fonts.remove(id));
    }
  }

  function row(name, family, ...actions) {
    const preview = element("span", "font-sample", sample);
    if (family) {
      preview.style.setProperty("font-family", `"${family}"`);
    } else {
      preview.classList.add("system");
    }
    return element("li", "", element("strong", "", name), preview, ...actions);
  }

  const side = [createSection({ title: "Fonts", name: "font-pick" },
    ...picks.map(([, , label]) => label), reset,
    element("label", "", "Add a font, up to 2 MB", input), message)];
  const main = [createSection({ title: "Your fonts", name: "font-list" }, list)];

  function draw() {
    const all = fonts.list();
    list.replaceChildren(row("System", null), ...all.map((font) => {
      const button = createButton({ label: "Delete", name: "danger", onClick: () => remove(font) });
      button.setAttribute("aria-label", `Delete ${font.name}`);
      return row(font.name, familyOf(font.id), button);
    }));
    for (const [, select] of picks) {
      select.replaceChildren(new Option("System", ""), ...all.map((font) => new Option(font.name, font.id)));
    }
  }

  function update() {
    const key = JSON.stringify(fonts.list());
    if (key !== drawn) {
      drawn = key;
      draw();
    }
    for (const [role, select] of picks) {
      select.value = fonts.chosen()[role];
    }
  }

  return { side, main, update };
}
