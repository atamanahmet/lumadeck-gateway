import { icon } from "../icons.js";
import { element } from "./element.js";

/**
 * The small covers of song rows. A cover loads only while its row is on screen.
 */
export function createRowArt(thumbs) {
  const items = new WeakMap();
  const visible = new Set();

  function show(node, source) {
    const image = element("img");
    image.src = source;
    image.alt = "";
    node.replaceChildren(image);
    observer.unobserve(node);
  }

  async function load(node) {
    const source = await thumbs.request(items.get(node), () => visible.has(node) && node.isConnected);
    if (source) {
      show(node, source);
    }
    if (source || visible.has(node)) {
      node.classList.remove("skeleton");
    }
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        visible.add(target);
        load(target);
      } else {
        visible.delete(target);
      }
    }
  });

  /**
   * A placeholder, replaced by the cover of item once the row is seen.
   */
  function create(item) {
    const node = element("span", "song-art", icon("note"));
    if (!item) {
      return node;
    }
    const source = thumbs.source(item);
    if (source) {
      show(node, source);
    } else {
      items.set(node, item);
      node.classList.add("skeleton");
      observer.observe(node);
    }
    return node;
  }

  function clear() {
    observer.disconnect();
    visible.clear();
  }

  return { create, clear };
}
