const solid = {
  previous: "M5 5h3v14H5zM20 5v14L9 12z",
  play: "M7 4l13 8-13 8z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  stop: "M6 6h12v12H6z",
  next: "M16 5h3v14h-3zM4 5l11 7-11 7z",
  eject: "M5 17h14v3H5zM12 4l8 10H4z",
};
const lines = {
  plus: "M12 5v14M5 12h14",
  lyrics: "M4 6h16M4 11h8M4 16h6M19 18v-7l2.5 2M19 18a2 2 0 1 1-4 0a2 2 0 1 1 4 0",
  download: "M12 4v15M5 12l7 7 7-7",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  list: "M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1",
  book: "M12 6c-2-2-5-2-9-1v14c4-1 7-1 9 1 2-2 5-2 9-1V5c-4-1-7-1-9 1zm0 0v14",
  close: "M6 6l12 12M18 6 6 18",
  file: "M6 3h8l4 4v14H6zM14 3v4h4",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  note: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M20 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
  check: "M4 12l5 5L20 6",
  back: "M15 5l-7 7 7 7",
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5",
  edit: "M11 4H4v16h16v-7M18 2l4 4-11 11H7v-4z",
  folder: "M3 6h6l2 3h10v10H3z",
  playlist: "M4 6h12M4 11h12M4 16h7M18 13v8M14 17h8",
  shuffle: "M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3",
  sun: "M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
};

export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", name in lines ? "icon line" : "icon");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", solid[name] ?? lines[name]);
  svg.append(path);
  return svg;
}

export const volumeStyles = [["wave", "Soundwave"], ["meter", "VU meter"], ["knob", "Hi-fi knob"], ["speaker", "Retro speaker"]];
const tone = "tone";
const volume = {
  wave: [["path", { d: "M3 10v4M7.5 7v10M16.5 8v8M21 11v2" }], ["path", { d: "M12 3v18", class: tone }]],
  meter: [
    ["rect", { x: 2, y: 4, width: 20, height: 16, rx: 3 }],
    ["path", { d: "M5.5 13a9 9 0 0 1 13 0" }],
    ["path", { d: "M12 17l4-7", class: tone }],
  ],
  knob: [
    ["circle", { cx: 12, cy: 13, r: 5.5 }],
    ["path", { d: "M4.5 18.5 5.5 18M2.5 12H4M5 5.5 6.2 6.7M12 2.5V4M19 5.5l-1.2 1.2M21.5 12H20M19.5 18.5 18.5 18" }],
    ["path", { d: "M12 13l3-3", class: tone }],
  ],
  speaker: [
    ["rect", { x: 5, y: 2, width: 14, height: 20, rx: 3 }],
    ["circle", { cx: 12, cy: 7, r: 1 }],
    ["circle", { cx: 12, cy: 15, r: 3.5, class: tone }],
  ],
};

/**
 * One of the volume icons, or the uploaded one in the text color. An unknown
 * style, or "custom" without an upload, gives the first.
 */
export function volumeIcon(style, custom = "") {
  if (style === "custom" && custom) {
    const mask = document.createElement("span");
    mask.className = "icon custom";
    mask.setAttribute("aria-hidden", "true");
    mask.style.setProperty("--mask", `url("${custom}")`);
    return mask;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon line");
  svg.setAttribute("aria-hidden", "true");
  for (const [tag, attributes] of volume[style] ?? volume.wave) {
    const part = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) {
      part.setAttribute(name, value);
    }
    svg.append(part);
  }
  return svg;
}
