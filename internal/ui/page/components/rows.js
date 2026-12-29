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

  function row({ title, detail, image, actions }) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.className = "rows-title";
    name.textContent = title;
    const extra = document.createElement("span");
    extra.textContent = detail ?? "";
    item.append(name, extra);
    if (image !== undefined) {
      const picture = document.createElement("img");
      picture.className = "thumbnail";
      picture.alt = "";
      item.prepend(picture);
    }
    for (const action of actions) {
      const button = createButton({ label: action.label, name: "rows-action", onClick: action.onClick });
      button.setAttribute("aria-label", `${action.label} ${title}`);
      button.setAttribute("aria-current", String(action.current ?? false));
      item.append(button);
    }
    return item;
  }

  /**
   * Sets the images apart from the rows, so a late image does not move the focus.
   */
  function showImages(items) {
    items.forEach(({ image }, index) => {
      const picture = list.children[index].querySelector("img");
      if (image && picture.getAttribute("src") !== image) {
        picture.src = image;
      }
    });
  }

  /**
   * Builds the list again only on change. Returns true when that removed the focus.
   */
  function update(items) {
    note.textContent = items === null ? "Loading" : items.length ? "" : empty;
    const key = JSON.stringify(items, (field, value) => (field === "image" ? "" : value));
    const changed = key !== shown;
    const focused = changed && list.contains(document.activeElement);
    if (changed) {
      shown = key;
      list.replaceChildren(...(items ?? []).map(row));
    }
    showImages(items ?? []);
    return focused;
  }

  return { element, update };
}
