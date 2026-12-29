import { element } from "./element.js";

export const createCard = (name, ...children) => element("section", `card ${name}`, ...children);

/**
 * A card with a heading that names it.
 */
export function createSection({ title, name }, ...children) {
  const heading = element("h2", "", title);
  heading.id = `${name}-title`;
  heading.tabIndex = -1;
  const section = createCard(`section ${name}`, heading, ...children);
  section.setAttribute("aria-labelledby", heading.id);
  return section;
}

/**
 * The two columns of a page. On a phone they stack.
 */
export function createPage(name, side, main) {
  return element("main", `page ${name}`, element("div", "side", ...side), element("div", "main", ...main));
}
