import { createSection } from "../components/card.js";
import { createChoice } from "../components/choice.js";
import { element } from "../components/element.js";
import { createPicture } from "../components/picture.js";
import { createTabs } from "../components/tabs.js";
import { createTextStyle } from "../components/text-style.js";
import { createVolumeSetting } from "../components/volume-setting.js";
import { createColors } from "./colors.js";
import { createFontsView } from "./fonts.js";

const names = [["tag", "Album tag"], ["folder", "Folder name"]];
const plays = [["list", "Whole list"], ["song", "This song only"]];
const switches = [["on", "On"], ["off", "Off"]];
const units = ["KB", "MB", "GB", "TB"].map((unit) => [unit, unit]);
const bars = [["tall", "Tall"], ["medium", "Medium"], ["slim", "Slim"], ["thin", "Thin"]];

function field(label, options, name, onPick) {
  const caption = element("p", "field", label);
  const choice = createChoice({ name, label, options, onPick });
  return { nodes: [caption, choice.element], update: choice.update };
}

function panel(name, side, main) {
  const node = element("div", "tab-panel", element("div", "side", ...side), element("div", "main", ...main));
  node.id = `panel-${name}`;
  return node;
}

export function createSettings(actions, { theme, fonts }) {
  const colors = createColors(theme);
  const fontsView = createFontsView(fonts);

  const textStyle = createTextStyle({ onChange: actions.onPreference });
  const styleSection = createSection({ title: "Size and style", name: "text-style" }, ...textStyle.nodes);

  const picture = createPicture({ onChange: actions.onPicture });
  const pictureSection = createSection({ title: "Screen picture", name: "picture" }, picture.element);

  const albumNames = field("Album names", names, "album-names", (value) => actions.onPreference("albumNames", value));
  const tap = field("A tap on a song plays", plays, "tap-plays", (value) => actions.onPreference("tapPlays", value));
  const bar = field("Top bar height on wide screens", bars, "bar-size", (value) => actions.onPreference("barSize", value));
  const unit = field("Storage shown in", units, "storage-unit", (value) => actions.onPreference("storageUnit", value));
  const device = createSection({ title: "This device", name: "device" },
    ...albumNames.nodes, ...tap.nodes, ...bar.nodes, ...unit.nodes);
  const volume = createVolumeSetting({ onChange: actions.onPreference });
  const volumeSection = createSection({ title: "Volume icon", name: "volume-icon" }, ...volume.nodes);
  const compression = field("Compression", switches, "compression", (value) => actions.onCompression(value === "on"));
  const network = createSection({ title: "Network", name: "network" }, ...compression.nodes);

  const panels = [
    ["colors", "Colors", panel("colors", colors.side, colors.main)],
    ["fonts", "Fonts", panel("fonts", fontsView.side, [styleSection, ...fontsView.main])],
    ["screen", "Screen", panel("screen", [], [pictureSection])],
    ["general", "General", panel("general", [device], [volumeSection, network])],
  ];
  const tabs = createTabs({ label: "Settings", tabs: panels, onPick: (name) => actions.onPreference("settingsTab", name) });
  const page = element("main", "page settings", tabs.element, ...panels.map(([, , node]) => node));

  function update(view) {
    const allowed = panels.map(([name]) => name).filter((name) => name !== "screen" || view.can("picture"));
    const open = tabs.update({ current: view.preferences.settingsTab, names: allowed });
    network.hidden = !view.can("network");
    picture.update(view);
    textStyle.update(view.preferences);
    volume.update(view.preferences);
    albumNames.update(view.preferences.albumNames, true);
    tap.update(view.preferences.tapPlays, true);
    bar.update(view.preferences.barSize, true);
    unit.update(view.preferences.storageUnit, true);
    const known = view.compression !== null;
    compression.update(known ? (view.compression ? "on" : "off") : null, known);
    if (open === "colors") {
      colors.update();
    } else if (open === "fonts") {
      fontsView.update();
    }
  }

  return { element: page, update };
}
