import { createButton, setLabel } from "./button.js";
import { element } from "./element.js";

const columns = ["Service", "Up", "CPU", "RAM", "Restarts", "Action"];
const words = { dropped: "dropped", missing: "missing" };

function node(tag, role, name = "", ...children) {
  const made = element(tag, name, ...children);
  made.setAttribute("role", role);
  return made;
}

function setText(target, text) {
  if (target.textContent !== text) {
    target.textContent = text;
  }
}

function createCells(name) {
  const cell = (kind, lead = "") => {
    const made = node("td", "cell", `service-number ${kind}`);
    made.dataset.lead = lead;
    return made;
  };
  const cells = { up: cell("up", "up "), cpu: cell("cpu", "CPU "), ram: cell("ram"), restarts: cell("restarts") };
  const action = node("td", "cell", "service-action");
  const row = node("tr", "row", "", name, cells.up, cells.cpu, cells.ram, cells.restarts, action);
  return { row, cells, action };
}

function createRow({ onRestart, onStop, onStart }) {
  let shown = null;
  const dot = node("span", "img", "service-dot");
  const title = element("span");
  const word = element("span", "service-word");
  word.setAttribute("aria-hidden", "true");
  const { row, cells, action } = createCells(node("th", "rowheader", "service-name", dot, title, word));
  const toggle = createButton({ label: "Stop", name: "service-button",
    onClick: () => (shown.toggle === "stop" ? onStop : onStart)(shown) });
  const restart = createButton({ label: "Restart", name: "service-button", onClick: () => onRestart(shown) });
  action.append(toggle, restart);

  function update(service) {
    shown = service;
    row.dataset.status = service.status;
    dot.setAttribute("aria-label", service.state);
    setText(title, service.title);
    setText(word, words[service.status] ?? "");
    for (const [key, cell] of Object.entries(cells)) {
      setText(cell, service[key]);
    }
    cells.restarts.dataset.unit = service.restarts === "1" ? " restart" : " restarts";
    cells.restarts.classList.toggle("restarted", service.restarts !== "0");
    const label = service.toggle === "start" ? "Start" : "Stop";
    setLabel(toggle, label);
    toggle.setAttribute("aria-label", `${label} ${service.title}`);
    toggle.hidden = !service.toggle;
    restart.setAttribute("aria-label", `Restart ${service.title}`);
    restart.hidden = !service.canRestart;
    toggle.disabled = restart.disabled = service.pending;
  }

  return { element: row, update };
}

/**
 * A table of the services with a total. Rows stay in place between updates, so
 * focus is kept.
 */
export function createServiceList(actions) {
  const note = element("p", "service-note");
  note.setAttribute("role", "status");
  const heads = columns.map((text) => {
    const head = node("th", "columnheader", "", element("span", "", text));
    head.scope = "col";
    return head;
  });
  const body = node("tbody", "rowgroup");
  const total = createCells(node("th", "rowheader", "service-name", "Total"));
  const table = node("table", "table", "service-table",
    node("thead", "rowgroup", "", node("tr", "row", "", ...heads)), body, node("tfoot", "rowgroup", "", total.row));
  const wrapper = element("div", "service-list", table);
  const rows = new Map();

  function update(view) {
    note.textContent = view.note;
    table.classList.toggle("old", view.old);
    const services = view.rows ?? [];
    wrapper.hidden = !services.length;
    const names = services.map(({ name }) => name).join();
    if (names !== [...rows.keys()].join()) {
      rows.clear();
      for (const { name } of services) {
        rows.set(name, createRow(actions));
      }
      body.replaceChildren(...[...rows.values()].map((row) => row.element));
    }
    for (const service of services) {
      rows.get(service.name).update(service);
    }
    if (view.total) {
      setText(total.cells.cpu, view.total.cpu);
      setText(total.cells.ram, view.total.ram);
    }
  }

  return { elements: [note, wrapper], update };
}
