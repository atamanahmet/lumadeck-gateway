import { createButton } from "../components/button.js";
import { createSection } from "../components/card.js";
import { confirmAction } from "../components/dialog.js";
import { element } from "../components/element.js";
import { createRows } from "../components/rows.js";
import { createServiceList } from "../components/service-list.js";
import { createTabPanel, createTabs } from "../components/tabs.js";

const powers = [
  ["standby", "Sleep"],
  ["wake", "Wake"],
  ["restart", "Restart", { title: "Restart the deck?", text: "Music stops while the Pi restarts." }],
  ["shutdown", "Shut down", { title: "Shut down the deck?", text: "It can only be started again at the deck." }],
];

const restartTexts = {
  player: "Music stops while the player restarts.",
  mpv: "Music stops while the sound player restarts.",
  screen: "The screen goes blank for a moment.",
  gateway: "This page loses the deck for a few seconds.",
};

const stopTexts = {
  player: "Music stops and the deck cannot play until you start it again. Sound (mpv) stops with it.",
  mpv: "Music stops. Nothing plays until you start it again.",
  screen: "The screen stops updating until you start it again.",
};

export function createDeck(actions, { files }) {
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

  async function askService({ name, title }, action, label, text) {
    if (!text || await confirmAction({ title: `${label} ${title}?`, text, action: label })) {
      actions.onService(name, action);
    }
  }

  const services = createServiceList({
    onRestart: (service) => askService(service, "restart", "Restart", restartTexts[service.name]),
    onStop: (service) => askService(service, "stop", "Stop", stopTexts[service.name]),
    onStart: (service) => askService(service, "start", "Start"),
  });
  const status = createSection({ title: "Services", name: "services" }, ...services.elements);

  const panels = [
    ["deck", "Deck", createTabPanel("deck", [power, storage, terminal], [devices])],
    ["status", "Status", createTabPanel("status", [], [status])],
    ["files", "Files", createTabPanel("files", [], [files.element])],
  ];
  let picked = "deck";
  const tabs = createTabs({
    label: "Deck",
    tabs: panels,
    onPick: (name) => {
      picked = name;
      actions.onTab();
    },
  });
  const page = element("main", "page tabbed deck", tabs.element, ...panels.map(([, , node]) => node));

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

  /**
   * Returns the open tab.
   */
  function update(view) {
    const names = ["deck", ...["status", "files"].filter(view.can)];
    const open = tabs.update({ current: picked, names });
    services.update(view.services);
    files.update(view.files);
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
    return open;
  }

  return { element: page, update };
}
