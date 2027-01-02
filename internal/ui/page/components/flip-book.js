import { element } from "./element.js";

const slices = 12;
const bendDegrees = 5;
const turnTime = 750;

/**
 * A booklet of two pages that turns like paper. The leaf is cut in slices, each
 * one bent a little more than the one before.
 */
export function createFlipBook({ onSpread }) {
  const book = element("div", "book");
  const stage = element("div", "turn-stage", book);
  let pages = [];
  let spread = 0;
  let busy = false;
  let leaf = [];

  const last = () => Math.floor(pages.length / 2);

  function face(name, index, offset, parent) {
    const node = element("div", name);
    if (pages[index]) {
      node.style.setProperty("background-image", `url("${pages[index]}")`);
      node.style.setProperty("background-position-x", `${offset}px`);
    } else {
      node.hidden = true;
    }
    parent.append(node);
  }

  function still(left, right) {
    book.replaceChildren();
    face("book-page left", left, 0, book);
    face("book-page right", right, 0, book);
  }

  function show() {
    leaf = [];
    still(spread * 2 - 1, spread * 2);
    onSpread(spread, last());
  }

  /**
   * Builds the leaf between the spread "from" and the next one.
   */
  function build(from) {
    still(from * 2 - 1, from * 2 + 2);
    const size = book.clientWidth / 2 / slices;
    book.style.setProperty("--slice", `${size}px`);
    leaf = [];
    let parent = book;
    for (let index = 0; index < slices; index += 1) {
      const slice = element("div", "slice");
      face("face", from * 2, -index * size, slice);
      face("face back", from * 2 + 1, -(slices - 1 - index) * size, slice);
      parent.append(slice);
      parent = slice;
      leaf.push(slice);
    }
  }

  /**
   * t is 0 with the leaf on the right, 1 with it on the left.
   */
  function pose(t) {
    const lift = Math.sin(Math.PI * t);
    const shade = (at) => lift * (0.1 + 0.25 * (at / slices));
    leaf.forEach((slice, index) => {
      slice.style.setProperty("transform", `rotateY(${index ? lift * bendDegrees : -180 * t}deg)`);
      for (const side of slice.querySelectorAll(":scope > .face")) {
        side.style.setProperty("--from", shade(index));
        side.style.setProperty("--to", shade(index + 1));
      }
    });
  }

  function animate(from, start, end) {
    busy = true;
    const time = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : turnTime * Math.abs(end - start);
    const began = performance.now();
    function step(now) {
      const done = time ? Math.min(1, Math.max(0, (now - began) / time)) : 1;
      pose(start + (end - start) * (0.5 - Math.cos(Math.PI * done) / 2));
      if (done < 1) {
        requestAnimationFrame(step);
        return;
      }
      spread = end ? from + 1 : from;
      busy = false;
      show();
    }
    requestAnimationFrame(step);
  }

  const leafFor = (direction) => {
    const from = direction > 0 ? spread : spread - 1;
    return busy || from < 0 || from >= last() ? null : from;
  };

  function turn(direction) {
    const from = leafFor(direction);
    if (from !== null) {
      build(from);
      animate(from, direction > 0 ? 0 : 1, direction > 0 ? 1 : 0);
    }
  }

  /**
   * Starts to drag a page at x. Returns move and drop, or null when no page is
   * on that side. A drop without a move turns the page.
   */
  function grab(x) {
    const box = book.getBoundingClientRect();
    const forward = x > box.left + box.width / 2;
    const from = leafFor(forward ? 1 : -1);
    if (from === null) {
      return null;
    }
    build(from);
    let t = forward ? 0 : 1;
    let moved = false;
    pose(t);
    return {
      move(to) {
        moved ||= Math.abs(to - x) > 5;
        if (moved) {
          t = Math.min(1, Math.max(0, (box.right - to) / box.width));
          pose(t);
        }
      },
      drop() {
        animate(from, t, (moved ? t > 0.5 : forward) ? 1 : 0);
      },
    };
  }

  /**
   * Shows new pages from the first one. ratio is the height of a page to its
   * width.
   */
  function open(sources, ratio) {
    pages = sources;
    spread = 0;
    book.style.setProperty("--ratio", ratio);
    show();
  }

  return { element: stage, open, turn, grab };
}
