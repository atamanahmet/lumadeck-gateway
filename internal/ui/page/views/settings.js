import { createButton } from "../components/button.js";
import { createSection } from "../components/card.js";
import { createChoice } from "../components/choice.js";
import { confirmAction } from "../components/dialog.js";
import { element } from "../components/element.js";
import { createNumberSlider } from "../components/number-slider.js";
import { createOffsetSlider } from "../components/offset-slider.js";
import { createPicture } from "../components/picture.js";
import { createTabPanel as panel, createTabs } from "../components/tabs.js";
import { createTextStyle } from "../components/text-style.js";
import { createVolumeRangeSetting } from "../components/volume-range.js";
import { createUploadTypesSetting } from "../components/upload-types-setting.js";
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
  const wheel = field("Wheel on empty space changes volume", switches, "wheel-volume", (value) => actions.onPreference("wheelVolume", value));
  const wheelSection = createSection({ title: "Mouse wheel", name: "mouse-wheel" },
    ...wheel.nodes, element("p", "field", "Applies when the wheel would not scroll anything."));
  const timing = createOffsetSlider({ label: "Timing", name: "lyrics-timing", onChange: actions.onLyricsOffset });
  const timingSource = element("p", "field");
  const timingSection = createSection({ title: "Lyrics timing", name: "lyrics-offset" }, ...timing.nodes, timingSource,
    createButton({ label: "Reset", onClick: actions.onLyricsReset }));
  const compression = field("Compression", switches, "compression", (value) => actions.onCompression(value === "on"));
  const network = createSection({ title: "Network", name: "network" }, ...compression.nodes);

  const range = createVolumeRangeSetting({ onChange: actions.onVolumeRange, onReset: actions.onVolumeRangeReset,
    onSave: actions.onVolumeRangeSave });
  const advanced = createSection({ title: "Advanced", name: "advanced" }, range.element);
  const clearCache = createButton({
    label: "Clear cover cache",
    onClick: async () => {
      const text = "Covers and pictures saved on this device are loaded again from the deck.";
      if (await confirmAction({ title: "Clear cover cache?", text, action: "Clear" })) {
        actions.onClearSaved();
      }
    },
  });
  const cache = createSection({ title: "Cover cache", name: "cover-cache" },
    element("p", "field", "Saved pictures, loaded again from the deck"), clearCache);

  const maxVolume = createNumberSlider({ name: "max-volume", label: "Maximum volume", min: 1, max: 100, onChange: actions.onVolumeMax });
  const maxSection = createSection({ title: "Maximum volume", name: "volume-cap" }, element("div", "volume-end", ...maxVolume.nodes));

  const uploadTypes = createUploadTypesSetting({ onChange: actions.onUploadTypes });
  const typesSection = createSection({ title: "Upload types", name: "upload-types" }, ...uploadTypes.elements);

  const defaultTiming = createOffsetSlider({ label: "Default", name: "lyrics-default", onChange: actions.onLyricsDefault });
  const defaultNote = element("p", "type-note");
  defaultNote.setAttribute("role", "alert");
  const defaultSection = createSection({ title: "Default lyrics timing", name: "lyrics-default-offset" }, ...defaultTiming.nodes,
    element("p", "field", "Applies to every device that has not set its own."), defaultNote);

  const panels = [
    ["colors", "Colors", panel("colors", colors.side, colors.main)],
    ["fonts", "Fonts", panel("fonts", fontsView.side, [styleSection, ...fontsView.main])],
    ["screen", "Screen", panel("screen", [], [pictureSection])],
    ["general", "General", panel("general", [device], [volumeSection, wheelSection, timingSection, network])],
    ["advanced", "Advanced", panel("advanced", [], [cache, maxSection, defaultSection, advanced, typesSection])],
  ];
  const tabs = createTabs({ label: "Settings", tabs: panels, onPick: (name) => actions.onPreference("settingsTab", name) });
  const page = element("main", "page tabbed settings", tabs.element, ...panels.map(([, , node]) => node));

  function update(view) {
    const needed = { screen: "picture" };
    const allowed = panels.map(([name]) => name).filter((name) => !needed[name] || view.can(needed[name]));
    const open = tabs.update({ current: view.preferences.settingsTab, names: allowed });
    network.hidden = !view.can("network");
    wheelSection.hidden = !view.can("volume");
    wheel.update(view.preferences.wheelVolume, true);
    advanced.hidden = !view.can("volumeRange");
    typesSection.hidden = !view.can("uploadTypes");
    uploadTypes.update(view.uploadTypes);
    const { ms, own, deck, note } = view.lyrics;
    timing.update(ms);
    timingSource.textContent = own ? "Your own setting" : "Using the deck default";
    defaultSection.hidden = !view.can("lyricsDefault") || deck === null;
    defaultTiming.update(deck ?? 0);
    defaultNote.textContent = note;
    maxSection.hidden = !view.can("volumeMax") || view.maxVolume === null;
    maxVolume.update(view.maxVolume);
    range.update(view.volumeRange);
    picture.update(view);
    textStyle.update(view.preferences);
    volume.update(view.preferences, view.maxVolume !== null);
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
