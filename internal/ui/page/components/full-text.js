import { element } from "./element.js";

const titles = "[data-full]";
const gap = 8;

/**
 * A clamped title is cut when a whole line is hidden, a few pixels of letter
 * tails do not count.
 */
const isCut = (node) => node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + gap;

/**
 * Lets the popup show the full text of this title when it is cut.
 */
export function cuttable(node) {
  node.dataset.full = "";
  return node;
}

/**
 * For a title outside a button: the keyboard reaches it only while it is cut.
 */
export function focusWhenCut(node) {
  cuttable(node);
  const check = () => (isCut(node) ? node.setAttribute("tabindex", "0") : node.removeAttribute("tabindex"));
  new ResizeObserver(check).observe(node);
  new MutationObserver(check).observe(node, { childList: true });
}

/**
 * One popup for every cut title: mouse hover, keyboard focus and a touch tap. A
 * tap on a cut title shows it and does nothing else.
 */
export function createFullText() {
  const popup = element("div", "full-text");
  popup.setAttribute("aria-hidden", "true");
  popup.hidden = true;
  document.body.append(popup);
  let anchor = null;
  let touched = false;

  const titleAt = (target) => target.closest?.(titles) ?? null;
  const inside = (target) => popup.contains(target) || Boolean(anchor?.contains(target));

  function hide() {
    anchor = null;
    popup.hidden = true;
  }

  function show(node) {
    if (!node || !isCut(node)) {
      return;
    }
    anchor = node;
    popup.textContent = node.textContent;
    popup.hidden = false;
    const box = node.getBoundingClientRect();
    const left = Math.max(gap, Math.min(box.left, document.documentElement.clientWidth - popup.offsetWidth - gap));
    const above = box.top - popup.offsetHeight - gap;
    popup.style.setProperty("--x", `${left}px`);
    popup.style.setProperty("--y", `${above >= gap ? above : box.bottom + gap}px`);
  }

  document.addEventListener("pointerdown", (event) => {
    touched = event.pointerType === "touch";
    if (!inside(event.target)) {
      hide();
    }
  }, true);
  document.addEventListener("click", (event) => {
    const node = titleAt(event.target);
    if (touched && node && isCut(node)) {
      event.preventDefault();
      event.stopPropagation();
      show(node);
    }
    touched = false;
  }, true);
  document.addEventListener("pointerover", (event) => {
    if (event.pointerType === "mouse" && !inside(event.target)) {
      hide();
      show(titleAt(event.target));
    }
  });
  document.addEventListener("focusin", (event) => {
    if (event.target.matches(":focus-visible")) {
      show(titleAt(event.target) ?? event.target.querySelector(titles));
    }
  });
  document.addEventListener("focusout", hide);
  document.addEventListener("keydown", (event) => event.key === "Escape" && hide());
  document.addEventListener("scroll", hide, true);
  window.addEventListener("hashchange", hide);
}
