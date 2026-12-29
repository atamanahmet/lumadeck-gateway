import { createButton } from "../components/button.js";
import { createCover } from "../components/cover.js";
import { createRelease } from "../components/release.js";
import { createTitles } from "../components/titles.js";
import { createTracks } from "../components/tracks.js";
import { createTransport } from "../components/transport.js";
import { createVolume } from "../components/volume.js";

export function createDisc(actions) {
  const element = document.createElement("main");
  element.className = "disc";
  let isShuffled = false;
  const cover = createCover();
  const titles = createTitles();
  const tracks = createTracks({ onPick: actions.onPlay });
  const volume = createVolume({ onChange: actions.onVolume });
  const transport = createTransport(actions);
  const shuffle = createButton({ label: "", name: "shuffle", onClick: () => actions.onShuffle(!isShuffled) });
  const eject = createButton({ label: "Eject", name: "eject", onClick: actions.onEject });
  const release = createRelease({ onPick: actions.onRelease });
  element.append(
    cover.element, titles.element, tracks.element, volume.element, transport.element, shuffle, eject, release.element);

  function update(view) {
    isShuffled = view.shuffle;
    cover.update({ source: view.cover, track: view.track });
    titles.update(view);
    tracks.update(view);
    volume.update(view);
    transport.update(view);
    release.update(view);
    shuffle.textContent = view.shuffle ? "Shuffle on" : "Shuffle off";
    eject.hidden = !view.canEject;
    shuffle.disabled = !view.ready;
    eject.disabled = !view.ready;
  }

  return { element, update };
}
