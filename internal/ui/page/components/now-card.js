import { element } from "./element.js";
import { cuttable } from "./full-text.js";

const platter = [
  ["circle", { cx: 30, cy: 34, r: 28, class: "record" }],
  ["circle", { cx: 30, cy: 34, r: 21, class: "groove" }],
  ["circle", { cx: 30, cy: 34, r: 16, class: "groove" }],
  ["path", { d: "M11.6 25.4A20.3 20.3 0 0 1 21.4 15.6M48.4 42.6A20.3 20.3 0 0 1 38.6 52.4", class: "shine" }],
  ["circle", { cx: 30, cy: 34, r: 10, class: "label" }],
  ["circle", { cx: 30, cy: 27.5, r: 2, class: "label-mark" }],
  ["circle", { cx: 30, cy: 34, r: 2, class: "spindle" }],
];
const arm = [["path", { d: "M58 6v22L48 40", class: "arm" }]];

/**
 * One drawing per layer, so the record turns as a whole and stays smooth.
 */
function layer(name, parts) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("class", name);
  for (const [tag, attributes] of parts) {
    const part = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) {
      part.setAttribute(name, value);
    }
    svg.append(part);
  }
  return svg;
}

function record() {
  const disc = element("span", "now-disc", layer("now-platter", platter), layer("now-arm", arm));
  disc.setAttribute("aria-hidden", "true");
  return disc;
}

/**
 * What plays now, beside the player on wide screens.
 */
export function createNowCard({ onOpen }) {
  const title = cuttable(element("span", "now-title"));
  const artist = cuttable(element("span", "now-artist"));
  const from = cuttable(element("span", "now-from"));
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
    card.classList.toggle("playing", view.playing);
    card.setAttribute("aria-label", ["Now playing", view.title, view.artist, view.from].filter(Boolean).join(", "));
  }

  return { element: card, update };
}
