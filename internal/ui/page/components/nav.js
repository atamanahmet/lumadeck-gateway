import { icon } from "../icons.js";
import { element as create } from "./element.js";
import { nameplate } from "./nameplate.js";

export function createNav(pages, { onTheme }) {
  const element = document.createElement("nav");
  element.className = "nav";
  const links = pages.map(([name, text]) => {
    const link = document.createElement("a");
    link.className = "key";
    link.href = `#${name}`;
    link.dataset.page = name;
    link.textContent = text;
    return link;
  });
  const badge = create("a", "nameplate", nameplate());
  badge.href = "https://github.com/atamanahmet?tab=repositories&q=lumadeck";
  badge.target = "_blank";
  badge.rel = "noopener noreferrer";
  badge.title = "Source on GitHub";
  badge.setAttribute("aria-label", "HI-FI DECK, source on GitHub");
  const theme = create("button", "key theme-toggle", icon("moon"));
  theme.type = "button";
  theme.addEventListener("click", onTheme);
  let shownMode = "";
  element.append(create("div", "nav-links", ...links), badge, theme);

  function update({ current, names, mode }) {
    for (const link of links) {
      link.hidden = !names.includes(link.dataset.page);
      if (link.dataset.page === current) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    }
    if (mode !== shownMode) {
      shownMode = mode;
      const dark = mode === "dark";
      theme.replaceChildren(icon(dark ? "sun" : "moon"));
      theme.setAttribute("aria-label", dark ? "Switch to light colors" : "Switch to dark colors");
    }
  }

  const link = (name) => links.find((each) => each.dataset.page === name);

  return { element, link, update };
}
