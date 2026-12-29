export function createSection({ title, name }, ...children) {
  const element = document.createElement("section");
  element.className = `section ${name}`;
  const heading = document.createElement("h2");
  heading.id = `${name}-title`;
  heading.tabIndex = -1;
  heading.textContent = title;
  element.setAttribute("aria-labelledby", heading.id);
  element.append(heading, ...children);
  return element;
}
