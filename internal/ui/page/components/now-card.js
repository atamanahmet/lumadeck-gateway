import { element } from "./element.js";
import { cuttable } from "./full-text.js";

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
export function createNowCard({ onOpen }) {
  const title = cuttable(element("span", "now-title"));
  const artist = element("span", "now-artist");
  const from = element("span", "now-from");
  const card = element("button", "now card", record(), element("span", "now-text", title, artist, from));
  card.type = "button";
  card.addEventListener("click", onOpen);

  function update(view) {
    for (const [node, text] of [[title, view.title], [artist, view.artist], [from, view.from]]) {
      if (node.textContent !== text) {
        node.textContent = text;
      }
    }
    card.disabled = !view.from;
    card.setAttribute("aria-label", ["Now playing", view.title, view.artist, view.from].filter(Boolean).join(", "));
  }

  return { element: card, update };
}
