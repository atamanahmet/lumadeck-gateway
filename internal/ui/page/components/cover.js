export function createCover() {
  const element = document.createElement("div");
  element.className = "cover";
  const image = document.createElement("img");
  image.alt = "Album cover";
  const number = document.createElement("span");
  element.append(image, number);

  /**
   * Shows the cover, or the track number when there is no cover.
   */
  function update({ source, track }) {
    image.hidden = !source;
    number.hidden = Boolean(source);
    number.textContent = track ?? "";
    if (source && image.getAttribute("src") !== source) {
      image.src = source;
    }
  }

  return { element, update };
}
