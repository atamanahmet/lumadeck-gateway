import { element } from "./element.js";
import { cuttable } from "./full-text.js";

/**
 * The cover, or the first letter of the album.
 */
export function albumArt(album, source) {
  const art = element("span", "album-art");
  if (source) {
    const image = element("img");
    image.src = source;
    image.alt = "";
    art.append(image);
  } else {
    art.textContent = [...album.title][0];
  }
  return art;
}

export function albumCard(album, source, onOpen) {
  const button = element("button", "album", albumArt(album, source),
    cuttable(element("span", "album-title", album.title)), element("span", "album-artist", album.artist ?? ""));
  button.type = "button";
  button.dataset.key = `album ${album.folder}`;
  button.addEventListener("click", onOpen);
  return element("li", "", button);
}
