import { element } from "./element.js";

const steps = { ArrowRight: 1, ArrowLeft: -1 };

/**
 * The panel of one tab, with the two columns of a page.
 */
export function createTabPanel(name, side, main) {
  const panel = element("div", "tab-panel", element("div", "side", ...side), element("div", "main", ...main));
  panel.id = `panel-${name}`;
  return panel;
}

/**
 * A tab list with arrow, Home and End keys. tabs holds [name, label, panel].
 */
export function createTabs({ label, tabs, onPick }) {
  const list = element("div", "tabs");
  list.setAttribute("role", "tablist");
  list.setAttribute("aria-label", label);
  let shown = tabs.map(([name]) => name);

  const buttons = tabs.map(([name, text, panel]) => {
    const button = element("button", "tab", text);
    button.type = "button";
    button.id = `tab-${name}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", panel.id);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", button.id);
    button.addEventListener("click", () => onPick(name));
    return button;
  });
  list.append(...buttons);

  list.addEventListener("keydown", (event) => {
    const at = shown.indexOf(event.target.id.slice("tab-".length));
    const to = { Home: 0, End: shown.length - 1 }[event.key]
      ?? (event.key in steps ? (at + steps[event.key] + shown.length) % shown.length : null);
    if (at < 0 || to === null) {
      return;
    }
    event.preventDefault();
    onPick(shown[to]);
    buttons[tabs.findIndex(([name]) => name === shown[to])].focus();
  });

  /**
   * Shows the allowed tabs and returns the open one.
   */
  function update({ current, names }) {
    shown = tabs.map(([name]) => name).filter((name) => names.includes(name));
    const open = shown.includes(current) ? current : shown[0];
    tabs.forEach(([name, , panel], index) => {
      const selected = name === open;
      buttons[index].hidden = !shown.includes(name);
      buttons[index].setAttribute("aria-selected", String(selected));
      buttons[index].tabIndex = selected ? 0 : -1;
      panel.hidden = !selected;
    });
    return open;
  }

  return { element: list, update };
}
