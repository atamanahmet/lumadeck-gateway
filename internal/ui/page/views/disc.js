import { createButton } from "../components/button.js";
import { createCover } from "../components/cover.js";
import { createRelease } from "../components/release.js";
import { createSlider } from "../components/slider.js";
import { createTitles } from "../components/titles.js";
import { createTracks } from "../components/tracks.js";
import { createTransport } from "../components/transport.js";

export function createDisc(actions) {
  const element = document.createElement("main");
  element.className = "disc";
  let isShuffled = false;
  const cover = createCover();
  const titles = createTitles();
  const tracks = createTracks({ onPick: actions.onPlay });
  const volume = createSlider({ label: "Volume", name: "volume", onChange: actions.onVolume });
  const transport = createTransport(actions);
  const shuffle = createButton({ label: "", name: "shuffle", onClick: () => actions.onShuffle(!isShuffled) });
  const eject = createButton({ label: "Eject", name: "eject", onClick: actions.onEject });
  const release = createRelease({ onPick: actions.onRelease });
  const other = document.createElement("p");
  other.className = "disc-other";
  const link = document.createElement("a");
  link.href = "#library";
  link.textContent = "Show in Library";
  other.append("Play or a track starts the CD. ", link);
  titles.element.append(other);
  element.append(
    cover.element, titles.element, tracks.element, volume.element, transport.element, shuffle, eject, release.element);

  function update(view) {
    isShuffled = view.shuffle;
    cover.update({ source: view.cover, track: view.track });
    titles.update(view.locked ? { title: "The library is playing", subtitle: view.song } : view);
    other.hidden = !view.locked;
    tracks.update(view);
    volume.update({ value: view.volume, enabled: view.ready });
    transport.update(view);
    release.update({ ...view, canPick: view.canPick && !view.locked });
    shuffle.textContent = view.shuffle ? "Shuffle on" : "Shuffle off";
    eject.hidden = !view.canEject;
    shuffle.disabled = eject.disabled = !view.ready || view.locked;
  }

  return { element, update };
}
