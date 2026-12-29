export function createNav(pages) {
  const element = document.createElement("nav");
  element.className = "nav";
  const links = pages.map(([name, text]) => {
    const link = document.createElement("a");
    link.href = `#${name}`;
    link.dataset.page = name;
    link.textContent = text;
    return link;
  });
  element.append(...links);

  function update({ current, names }) {
    for (const link of links) {
      link.hidden = !names.includes(link.dataset.page);
      if (link.dataset.page === current) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    }
  }

  return { element, update };
}
