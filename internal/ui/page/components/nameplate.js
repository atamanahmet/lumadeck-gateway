const letters = [
  [59, "M0 0h10v13h10V0h10v36H20V23H10v13H0z"],
  [96, "M0 0h10v36H0z"],
  [113, "M0 15h17v9H0z"],
  [137, "M0 0h24v9H10v5h12v9H10v13H0z"],
  [168, "M0 0h10v36H0z"],
  [202, "M0 0h13c11 0 18 7 18 18s-7 18-18 18H0zM10 9v18h3c5 0 8-3 8-9s-3-9-8-9z"],
  [240, "M0 0h24v9H10v5h12v8H10v4h14v10H0z"],
  [271, "M31 7C27 2 23 0 18 0C7 0 0 8 0 18s7 18 18 18c5 0 9-2 13-7l-7-6c-2 2-4 4-6 4c-5 0-8-4-8-9s3-9 8-9c2 0 4 1 6 3z"],
  [309, "M0 0h10v14L20 0h12L19 17l13 19H20L10 21v15H0z"],
];
const face = "M32 14H368A18 18 0 0 1 386 32V37.8A19 19 0 1 0 386 70.2V76A18 18 0 0 1 368 94H32A18 18 0 0 1 14 76V70.2A19 19 0 1 0 14 37.8V32A18 18 0 0 1 32 14Z";
const rim = { x: 3, y: 4, width: 394, height: 100, rx: 22 };

const draw = (tag, attributes = {}, ...children) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
};

function gradient(id, stops, attributes) {
  return draw("linearGradient", { id, ...attributes },
    ...stops.map(([offset, tone]) => draw("stop", { offset, class: tone })));
}

/**
 * Noise in black, only where the shape is.
 */
function noise(id, frequency, octaves, seed, contrast) {
  return draw("filter", { id },
    draw("feTurbulence", { type: "fractalNoise", baseFrequency: frequency, numOctaves: octaves, seed }),
    draw("feColorMatrix", { values: `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${contrast}` }),
    draw("feComposite", { in2: "SourceAlpha", operator: "in" }));
}

function definitions() {
  return draw("defs", {},
    gradient("plate-rim", [[0, "rim-top"], [0.5, "rim-middle"], [1, "rim-bottom"]], { x2: 0.15, y2: 1 }),
    gradient("plate-face", [[0, "face-top"], [0.45, "face-middle"], [1, "face-bottom"]], { x2: 0.4, y2: 1 }),
    gradient("plate-letter", [[0, "letter-top"], [1, "letter-bottom"]], { x1: 0, y1: 36, x2: 0, y2: 72, gradientUnits: "userSpaceOnUse" }),
    gradient("plate-screw", [[0, "screw-light"], [0.55, "screw-middle"], [1, "screw-dark"]], { x2: 1, y2: 1 }),
    draw("filter", { id: "plate-bevel", x: "-10%", y: "-10%", width: "120%", height: "120%" },
      draw("feGaussianBlur", { in: "SourceAlpha", stdDeviation: 1.7, result: "blur" }),
      draw("feSpecularLighting", { in: "blur", surfaceScale: 3.5, specularConstant: 0.65, specularExponent: 14, "lighting-color": "white", result: "light" },
        draw("feDistantLight", { azimuth: 255, elevation: 42 })),
      draw("feComposite", { in: "light", in2: "SourceAlpha", operator: "in", result: "light" }),
      draw("feComposite", { in: "SourceGraphic", in2: "light", operator: "arithmetic", k2: 1, k3: 0.8 })),
    noise("plate-brush", "0.006 0.7", 3, 4, "2.6 0 0 0 -0.9"),
    noise("plate-wear", "0.09 0.14", 5, 9, "4 0 0 0 -1.9"),
    draw("filter", { id: "plate-blur", x: "-10%", y: "-30%", width: "120%", height: "160%" },
      draw("feGaussianBlur", { stdDeviation: 1.8 })));
}

const screw = (x, turn) => draw("g", { transform: `translate(${x} 54)` },
  draw("circle", { r: 10.5, cy: 1.5, opacity: 0.45 }),
  draw("circle", { r: 9.5, fill: "url(#plate-screw)", filter: "url(#plate-bevel)" }),
  draw("path", { d: "M-8 0H8", class: "screw-slot", transform: `rotate(${turn})` }));

const word = () => letters.map(([x, d]) => draw("path", { d, transform: `translate(${x} 36)` }));

/**
 * The HI-FI DECK name plate: a cast rim around two slotted screws, a brushed
 * face and raised letters. Its colors follow the accent. Draw it once per page.
 */
export function nameplate() {
  return draw("svg", { viewBox: "0 0 400 112", "aria-hidden": "true" },
    definitions(),
    draw("rect", { ...rim, x: 5, y: 7, width: 390, opacity: 0.45, filter: "url(#plate-blur)" }),
    draw("rect", { ...rim, fill: "url(#plate-rim)", filter: "url(#plate-bevel)" }),
    draw("path", { d: face, fill: "url(#plate-face)" }),
    draw("path", { d: face, filter: "url(#plate-brush)", opacity: 0.22 }),
    draw("path", { d: face, class: "groove-dark" }),
    draw("path", { d: face, class: "groove-light", transform: "translate(0 1.6)" }),
    draw("g", { "fill-rule": "evenodd", opacity: 0.5, transform: "translate(1 3)" }, ...word()),
    draw("g", { "fill-rule": "evenodd", fill: "url(#plate-letter)", filter: "url(#plate-bevel)" }, ...word()),
    draw("rect", { ...rim, filter: "url(#plate-wear)", opacity: 0.08 }),
    screw(24, -40),
    screw(376, 25));
}
