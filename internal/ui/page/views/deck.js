import { createButton } from "../components/button.js";
import { createSection, createPage } from "../components/card.js";
import { confirmAction } from "../components/dialog.js";
import { element } from "../components/element.js";
import { createRows } from "../components/rows.js";

const powers = [
  ["standby", "Sleep"],
  ["wake", "Wake"],
  ["restart", "Restart", { title: "Restart the deck?", text: "Music stops while the Pi restarts." }],
  ["shutdown", "Shut down", { title: "Shut down the deck?", text: "It can only be started again at the deck." }],
];

export function createDeck(actions) {
  const buttons = element("div", "quad", ...powers.map(([action, label, question]) => createButton({
    label,
    name: question ? "danger" : "",
    onClick: async () => {
      if (!question || await confirmAction({ ...question, action: label })) {
        actions.onPower(action);
      }
    },
  })));
  const power = createSection({ title: "Power", name: "power" }, buttons);

  const rows = createRows({ empty: "No devices." });
  const devices = createSection({ title: "Devices", name: "devices" }, rows.element);

  const link = element("a", "button", "Open terminal");
  link.href = "terminal/";
  link.target = "_blank";
  link.rel = "noopener";
  const terminal = createSection({ title: "Terminal", name: "terminal" }, link);

  const meter = element("progress", "storage-meter");
  meter.setAttribute("aria-label", "Space used on the deck");
  const space = element("p", "storage-text");
  const storage = createSection({ title: "Storage", name: "storage" }, meter, space);

  const page = createPage("deck", [power, storage, terminal], [devices]);

  async function remove(name) {
    if (await confirmAction({ title: "Remove device?", text: `${name} must ask to join again.`, action: "Remove" })) {
      actions.onRemove(name);
    }
  }

  function items(view) {
    return view.devices?.map(({ name, role }) => {
      const own = name === view.ownName;
      return {
        title: name,
        detail: own ? `${role}, this device` : role,
        actions: own ? [] : [{ label: "Remove", tone: "danger", onClick: () => remove(name) }],
      };
    });
  }

  function update(view) {
    power.hidden = !view.can("power");
    storage.hidden = !view.can("deck");
    space.textContent = view.storage.text;
    meter.hidden = view.storage.used === null;
    meter.value = view.storage.used ?? 0;
    devices.hidden = !view.can("devices");
    terminal.hidden = !view.can("terminal");
    if (rows.update(items(view) ?? null)) {
      devices.querySelector("h2").focus();
    }
  }

  return { element: page, update };
}
