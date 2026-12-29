import { hexToRgb, luminance } from "./color.js";

const key = "lumadeck-theme";
const darkBelow = 0.2;

export const colorNames = ["background", "card", "button", "text", "accent", "danger"];
export const presets = [["cream", "Cream"], ["white", "White"], ["dark", "Dark"]];
const defaultPreset = { light: "cream", dark: "dark" };

/**
 * The colors of this device. Light and dark each keep their own preset and
 * changes. paint applies the saved choices and returns the mode on screen.
 */
export function createTheme({ paint, onChange = () => {}, openStorage = () => localStorage }) {
  let saved = read();
  let mode = paint(saved);

  function read() {
    try {
      return { ...JSON.parse(openStorage().getItem(key)) };
    } catch {
      return {};
    }
  }

  function write() {
    try {
      openStorage().setItem(key, JSON.stringify(saved));
    } catch {
      return;
    }
  }

  function keep(changes) {
    saved = { ...saved, ...changes };
    write();
    repaint();
  }

  function repaint() {
    mode = paint(saved);
    onChange();
  }

  const side = () => ({ preset: defaultPreset[mode], colors: {}, ...saved[mode] });
  const keepSide = (changes) => keep({ [mode]: { ...side(), ...changes } });

  return {
    mode: () => mode,
    preset: () => side().preset,
    fromCover: () => saved.fromCover ?? false,
    toggle: () => keep({ mode: mode === "dark" ? "light" : "dark" }),
    setPreset: (preset) => keepSide({ preset, colors: {}, tone: undefined }),
    reset: () => keepSide({ colors: {}, tone: undefined }),
    setColor(name, hex) {
      const colors = { ...side().colors, [name]: hex };
      const tone = colors.background && (luminance(hexToRgb(colors.background)) < darkBelow ? "dark" : "light");
      keepSide({ colors, tone: tone || undefined });
    },
    setFromCover: (fromCover) => keep({ fromCover }),
    systemChanged: repaint,
  };
}
