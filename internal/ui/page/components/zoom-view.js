import { unzoomed, zoomAt, zoomStep } from "../state/zoom.js";
import { createButton } from "./button.js";
import { element } from "./element.js";

/**
 * Zooms its content with buttons or the wheel. Zoomed in, a drag moves the
 * content, else the drag goes to grab(x).
 */
export function createZoomView(content, { grab }) {
  const layer = element("div", "zoom-layer", content);
  const view = element("div", "zoom-view", layer);
  let zoom = unzoomed;
  let drag = null;

  const less = createButton({ label: "−", onClick: () => set(zoomAt(zoom, 1 / zoomStep)) });
  less.setAttribute("aria-label", "Zoom out");
  const more = createButton({ label: "+", onClick: () => set(zoomAt(zoom, zoomStep)) });
  more.setAttribute("aria-label", "Zoom in");
  const reset = createButton({ label: "Reset zoom", onClick: () => set(unzoomed) });

  function set(next) {
    zoom = next;
    layer.style.setProperty("transform", `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`);
    view.classList.toggle("zoomed", zoom.scale > 1);
    less.disabled = reset.disabled = zoom.scale === 1;
  }

  view.addEventListener("wheel", (event) => {
    event.preventDefault();
    const box = view.getBoundingClientRect();
    const point = { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
    set(zoomAt(zoom, event.deltaY < 0 ? zoomStep : 1 / zoomStep, point));
  }, { passive: false });

  view.addEventListener("pointerdown", (event) => {
    if (zoom.scale > 1) {
      let { clientX: x, clientY: y } = event;
      drag = {
        move(toX, toY) {
          set({ ...zoom, x: zoom.x + toX - x, y: zoom.y + toY - y });
          [x, y] = [toX, toY];
        },
        drop() {},
      };
    } else {
      drag = grab(event.clientX);
    }
    if (drag) {
      view.setPointerCapture(event.pointerId);
    }
  });
  view.addEventListener("pointermove", (event) => drag?.move(event.clientX, event.clientY));
  for (const end of ["pointerup", "pointercancel"]) {
    view.addEventListener(end, () => {
      drag?.drop();
      drag = null;
    });
  }

  set(unzoomed);
  return { element: view, buttons: [less, more, reset], reset: () => set(unzoomed) };
}
