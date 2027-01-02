import { createButton } from "./button.js";
import { element } from "./element.js";

/**
 * Pictures to put in order by dragging them, or with the arrow keys. order()
 * gives the values as they are shown.
 */
export function createSortable(items) {
  const values = new WeakMap();
  const list = element("ol", "sortable");
  const tiles = () => Array.from(list.children);

  const number = () => tiles().forEach((tile, index) =>
    tile.firstChild.setAttribute("aria-label", `Page ${index + 1}. Drag, or use the arrow keys, to move it.`));

  /**
   * Moves the neighbors, so the dragged tile keeps the pointer.
   */
  function moveTo(tile, at) {
    while (tiles().indexOf(tile) < at) {
      list.insertBefore(tile.nextSibling, tile);
    }
    while (tiles().indexOf(tile) > at) {
      list.insertBefore(tile.previousSibling, tile.nextSibling);
    }
    number();
  }

  for (const { preview, value } of items) {
    const image = element("img");
    image.src = preview;
    image.alt = "";
    image.draggable = false;
    const handle = element("button", "sort-handle", image);
    handle.type = "button";
    const remove = createButton({ name: "sort-remove danger", icon: "close", onClick: () => {
      tile.remove();
      number();
    } });
    remove.setAttribute("aria-label", "Leave this page out");
    const tile = element("li", "", handle, remove);
    values.set(tile, value);

    handle.addEventListener("pointerdown", (event) => handle.setPointerCapture(event.pointerId));
    handle.addEventListener("pointermove", (event) => {
      if (!handle.hasPointerCapture(event.pointerId)) {
        return;
      }
      const over = document.elementFromPoint(event.clientX, event.clientY)?.closest("li");
      if (over && over !== tile && over.parentElement === list) {
        moveTo(tile, tiles().indexOf(over));
      }
    });
    handle.addEventListener("keydown", (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (step) {
        event.preventDefault();
        event.stopPropagation();
        moveTo(tile, Math.min(tiles().length - 1, Math.max(0, tiles().indexOf(tile) + step)));
      }
    });
    list.append(tile);
  }
  number();

  return { element: list, order: () => tiles().map((tile) => values.get(tile)) };
}
