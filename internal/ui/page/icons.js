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
