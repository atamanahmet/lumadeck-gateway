import { element } from "./element.js";
import { focusWhenCut } from "./full-text.js";

const parts = [
  ["circle", { cx: 30, cy: 34, r: 28, class: "record" }],
  ["circle", { cx: 30, cy: 34, r: 21, class: "groove" }],
  ["circle", { cx: 30, cy: 34, r: 16, class: "groove" }],
  ["circle", { cx: 30, cy: 34, r: 10, class: "label" }],
  ["circle", { cx: 30, cy: 34, r: 2, class: "spindle" }],
  ["path", { d: "M58 6v22L48 40", class: "arm" }],
];

function record() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("class", "now-disc");
  svg.setAttribute("aria-hidden", "true");
  for (const [tag, attributes] of parts) {
    const part = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) {
      part.setAttribute(name, value);
    }
    svg.append(part);
  }
  return svg;
}

/**
 * What plays now, beside the player on wide screens.
 */
export function createNowCard() {
  const title = element("h2", "now-title");
  focusWhenCut(title);
  const artist = element("p", "now-artist");
  const from = element("p", "now-from");
  const card = element("section", "now card", record(), element("div", "now-text", title, artist, from));
  card.setAttribute("aria-label", "Now playing");

  function update(view) {
    for (const [node, text] of [[title, view.title], [artist, view.artist], [from, view.from]]) {
      if (node.textContent !== text) {
        node.textContent = text;
      }
    }
  }

  return { element: card, update };
}
