export function createTitles() {
  const element = document.createElement("div");
  element.className = "titles";
  element.setAttribute("aria-live", "polite");
  const title = document.createElement("h1");
  const subtitle = document.createElement("p");
  const parts = ["wide-only", "phone-only"].map((name) => {
    const [heading, line] = [title, subtitle].map((parent) => parent.appendChild(document.createElement("span")));
    heading.className = line.className = name;
    return [heading, line];
  });
  element.append(title, subtitle);

  /**
   * A wide screen has the track beside the player, so it can show the album.
   */
  function update(view) {
    const texts = [view.wide ?? view, view];
    parts.forEach(([heading, line], index) => {
      if (heading.textContent !== texts[index].title) {
        heading.textContent = texts[index].title;
      }
      if (line.textContent !== texts[index].subtitle) {
        line.textContent = texts[index].subtitle;
      }
    });
  }

  return { element, update };
}
