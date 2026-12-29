import { createButton } from "./button.js";

/**
 * A list of names, each with its own buttons.
 */
export function createRows({ empty }) {
  const element = document.createElement("div");
  element.className = "rows";
  const list = document.createElement("ul");
  const note = document.createElement("p");
  element.append(list, note);
  let shown = "";

  function row({ title, detail, actions }) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.className = "rows-title";
    name.textContent = title;
    const extra = document.createElement("span");
    extra.textContent = detail ?? "";
    item.append(name, extra);
    for (const action of actions) {
      const button = createButton({ label: action.label, name: "rows-action", onClick: action.onClick });
      button.setAttribute("aria-label", `${action.label} ${title}`);
      button.setAttribute("aria-current", String(action.current ?? false));
      item.append(button);
    }
    return item;
  }

  /**
   * Builds the list again only on change. Returns true when that removed the focus.
   */
  function update(items) {
    note.textContent = items === null ? "Loading" : items.length ? "" : empty;
    const key = JSON.stringify(items);
    if (key === shown) {
      return false;
    }
    shown = key;
    const focused = list.contains(document.activeElement);
    list.replaceChildren(...(items ?? []).map(row));
    return focused;
  }

  return { element, update };
}
