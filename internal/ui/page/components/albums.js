import { element } from "./element.js";
import { cuttable } from "./full-text.js";

/**
 * The cover, a skeleton while it loads, or the first letter of the album.
 */
export function albumArt(album, source, loading) {
  const art = element("span", loading ? "album-art skeleton" : "album-art");
  if (source) {
    const image = element("img");
    image.src = source;
    image.alt = "";
    art.append(image);
  } else if (!loading) {
    art.textContent = [...album.title][0];
  }
  return art;
}

export function albumCard(album, { source, loading }, onOpen) {
  const button = element("button", "album", albumArt(album, source, loading),
    cuttable(element("span", "album-title", album.title)), element("span", "album-artist", album.artist ?? ""));
  button.type = "button";
  button.dataset.key = `album ${album.folder}`;
  button.addEventListener("click", onOpen);
  return element("li", "", button);
}
