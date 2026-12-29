import { createButton } from "../components/button.js";
import { createRows } from "../components/rows.js";
import { createSection } from "../components/section.js";

const powers = [
  ["standby", "Sleep"],
  ["wake", "Wake"],
  ["restart", "Restart", "Restart the Pi?"],
  ["shutdown", "Shut down", "Shut down the Pi? It can only be started again at the deck."],
];

export function createDeck(actions) {
  const element = document.createElement("main");
  element.className = "deck page";

  const buttons = document.createElement("div");
  buttons.className = "button-row";
  buttons.append(...powers.map(([action, label, question]) => createButton({
    label,
    name: `power-${action}`,
    onClick: () => (!question || confirm(question)) && actions.onPower(action),
  })));
  const power = createSection({ title: "Power", name: "power" }, buttons);

  const rows = createRows({ empty: "No devices." });
  const devices = createSection({ title: "Devices", name: "devices" }, rows.element);

  const link = document.createElement("a");
  link.className = "button";
  link.href = "terminal/";
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = "Open terminal";
  const terminal = createSection({ title: "Terminal", name: "terminal" }, link);

  element.append(power, devices, terminal);

  function items(view) {
    return view.devices?.map(({ name, role }) => {
      const own = name === view.ownName;
      const onClick = () => confirm(`Remove ${name}?`) && actions.onRemove(name);
      return {
        title: name,
        detail: own ? `${role}, this device` : role,
        actions: own ? [] : [{ label: "Remove", onClick }],
      };
    });
  }

  function update(view) {
    power.hidden = !view.can("power");
    devices.hidden = !view.can("devices");
    terminal.hidden = !view.can("terminal");
    if (rows.update(items(view) ?? null)) {
      devices.querySelector("h2").focus();
    }
  }

  return { element, update };
}
