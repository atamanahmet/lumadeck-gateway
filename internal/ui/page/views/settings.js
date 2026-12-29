import { createChoice } from "../components/choice.js";
import { createPicture } from "../components/picture.js";
import { createSection } from "../components/section.js";

const names = [["tag", "Album tag"], ["folder", "Folder name"]];
const plays = [["list", "Whole list"], ["song", "This song only"]];
const switches = [["on", "On"], ["off", "Off"]];

function field(label, options, name, onPick) {
  const caption = document.createElement("p");
  caption.className = "field";
  caption.textContent = label;
  const choice = createChoice({ name, label, options, onPick });
  return { nodes: [caption, choice.element], update: choice.update };
}

export function createSettings(actions) {
  const element = document.createElement("main");
  element.className = "settings page";

  const picture = createPicture({ onChange: actions.onPicture });
  const pictureSection = createSection({ title: "Screen picture", name: "picture" }, picture.element);

  const albumNames = field("Album names", names, "album-names", (value) => actions.onPreference("albumNames", value));
  const tap = field("A tap on a song plays", plays, "tap-plays", (value) => actions.onPreference("tapPlays", value));
  const device = createSection({ title: "This device", name: "device" }, ...albumNames.nodes, ...tap.nodes);

  const compression = field("Compression", switches, "compression", (value) => actions.onCompression(value === "on"));
  const network = createSection({ title: "Network", name: "network" }, ...compression.nodes);

  element.append(pictureSection, device, network);

  function update(view) {
    pictureSection.hidden = !view.can("picture");
    network.hidden = !view.can("network");
    picture.update(view);
    albumNames.update(view.preferences.albumNames, true);
    tap.update(view.preferences.tapPlays, true);
    const known = view.compression !== null;
    compression.update(known ? (view.compression ? "on" : "off") : null, known);
  }

  return { element, update };
}
