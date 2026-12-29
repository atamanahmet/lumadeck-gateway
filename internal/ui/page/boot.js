/**
 * Applies the saved theme before the first paint, and holds the paint back
 * while a saved font loads.
 */
(() => {
  const root = document.documentElement;
  const colors = ["background", "card", "button", "text", "accent", "danger"];
  const fontWait = 2000;

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? {};
    } catch {
      return {};
    }
  }

  function paint(saved) {
    const mode = saved.mode ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const side = saved[mode] ?? {};
    const preset = side.preset ?? (mode === "dark" ? "dark" : "cream");
    root.dataset.preset = preset;
    root.dataset.tone = side.tone ?? ({ cream: "light", white: "light", dark: "dark" }[preset] ?? mode);
    for (const name of colors) {
      if (side.colors?.[name]) {
        root.style.setProperty(`--color-${name}`, side.colors[name]);
      } else {
        root.style.removeProperty(`--color-${name}`);
      }
    }
    const background = getComputedStyle(root).getPropertyValue("--color-background").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", background);
    return mode;
  }

  paint(read("lumadeck-theme"));
  const fonts = read("lumadeck-fonts");
  if (fonts.heading || fonts.body) {
    root.classList.add("fonts-wait");
    setTimeout(() => root.classList.remove("fonts-wait"), fontWait);
  }
  globalThis.paintTheme = paint;
})();
