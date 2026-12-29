export function createTitles() {
  const element = document.createElement("div");
  element.className = "titles";
  element.setAttribute("aria-live", "polite");
  const title = document.createElement("h1");
  const subtitle = document.createElement("p");
  element.append(title, subtitle);

  function update(view) {
    if (title.textContent !== view.title) {
      title.textContent = view.title;
    }
    if (subtitle.textContent !== view.subtitle) {
      subtitle.textContent = view.subtitle;
    }
  }

  return { element, update };
}
