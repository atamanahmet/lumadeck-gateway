import { createButton } from "../components/button.js";
import { createSection } from "../components/card.js";
import { createChoice } from "../components/choice.js";
import { createColorWheel } from "../components/color-wheel.js";
import { element } from "../components/element.js";
import { problems } from "../state/legibility.js";
import { colorNames, groups, presets } from "../state/theme.js";

const labels = { background: "Background", card: "Card", button: "Button", text: "Text", accent: "Accent", danger: "Danger" };
const switches = [["on", "On"], ["off", "Off"]];

function swatch(hex) {
  const node = element("span", "swatch");
  node.style.setProperty("--swatch", hex);
  return node;
}

function presetSwatch(preset) {
  const node = element("span", "preset-swatch");
  node.dataset.preset = preset;
  return node;
}

/**
 * The colors tab: preset, the six main colors and a warning for hard to read
 * ones.
 */
export function createColors(theme) {
  let editing = colorNames[0];
  let colors = {};
  let warned = "";

  const mode = element("p", "field");
  const choices = groups.map((group) => [group, createChoice({ name: "preset", label: `${group} presets`,
    options: presets.filter((preset) => preset[2] === group), onPick: theme.setPreset, mark: presetSwatch })]);
  const picker = element("div", "presets", ...choices.map(([group, choice]) =>
    element("div", "preset-group", element("p", "field", group), choice.element)));
  const cover = createChoice({ name: "from-cover", label: "Accent from cover", options: switches,
    onPick: (value) => theme.setFromCover(value === "on") });
  const reset = createButton({ label: "Reset to preset", onClick: theme.reset });

  const wheel = createColorWheel({ onPick: (hex) => theme.setColor(editing, hex) });
  const chips = colorNames.map((name) => {
    const chip = createButton({ label: labels[name], name: "color-chip", onClick: () => {
      editing = name;
      show();
    } });
    chip.prepend(swatch(""));
    return [name, chip];
  });
  const code = element("p", "field");
  const warnings = element("div", "warnings");
  warnings.setAttribute("role", "status");

  const side = [createSection({ title: "Theme", name: "theme" },
    mode, element("p", "field", "Accent from cover"), cover.element, reset), warnings];
  const main = [createSection({ title: "Colors", name: "colors" },
    picker, element("div", "color-edit", element("div", "color-chips", ...chips.map(([, chip]) => chip)), wheel.element, code))];

  function warn(found) {
    const key = JSON.stringify(found);
    if (key === warned) {
      return;
    }
    warned = key;
    warnings.replaceChildren(...found.map(({ name, label, suggestion }) => {
      const use = createButton({ label: `Use ${suggestion}`, onClick: () => theme.setColor(name, suggestion) });
      use.prepend(swatch(suggestion));
      return element("div", "warning", element("p", "", `${label} is hard to read with these colors.`), use);
    }));
  }

  function show() {
    for (const [name, chip] of chips) {
      chip.classList.toggle("selected", name === editing);
      chip.setAttribute("aria-pressed", String(name === editing));
      chip.querySelector(".swatch").style.setProperty("--swatch", colors[name]);
    }
    wheel.update(labels[editing], colors[editing]);
    code.textContent = `${labels[editing]} ${colors[editing]}`;
  }

  function update() {
    const styles = getComputedStyle(document.documentElement);
    colors = Object.fromEntries(colorNames.map((name) => [name, styles.getPropertyValue(`--color-${name}`).trim()]));
    mode.textContent = `These are the ${theme.mode()} colors. A preset from the other side switches to it.`;
    for (const [, choice] of choices) {
      choice.update(theme.preset(), true);
    }
    cover.update(theme.fromCover() ? "on" : "off", true);
    show();
    warn(problems(colors, parseFloat(styles.getPropertyValue("--tint")) / 100));
  }

  return { side, main, update };
}
