import { createCard, createPage } from "../components/card.js";
import { createCover } from "../components/cover.js";
import { element } from "../components/element.js";
import { createRelease } from "../components/release.js";
import { createTitles } from "../components/titles.js";
import { createTracks } from "../components/tracks.js";

export function createDisc(actions) {
  const cover = createCover();
  const titles = createTitles();
  const tracks = createTracks({ onPick: actions.onPlay });
  const release = createRelease({ onPick: actions.onRelease });
  const link = element("a", "", "Show in Library");
  link.href = "#library";
  const other = element("p", "disc-other", "Play or a track starts the CD. ", link);
  const page = createPage("disc",
    [createCard("cover-card", cover.element)],
    [createCard("track-card", titles.element, other, release.element, tracks.element)]);

  function update(view) {
    cover.update({ source: view.cover, track: view.track });
    titles.update(view.locked ? { title: "The library is playing", subtitle: view.song } : view);
    other.hidden = !view.locked;
    tracks.update(view);
    release.update({ ...view, canPick: view.canPick && !view.locked });
  }

  return { element: page, update };
}
