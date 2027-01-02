import { createButton } from "./button.js";

export function createLyricsButton(onClick) {
  const button = createButton({ name: "lyrics-open", icon: "lyrics", onClick });
  button.setAttribute("aria-label", "Lyrics");
  button.title = "Lyrics";
  return button;
}
