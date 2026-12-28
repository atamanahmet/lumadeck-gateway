import { call, post } from "./api.js";
import { attempt } from "./notice.js";

const element = (id) => document.getElementById(id);
const askWait = 3000;

let timer = 0;
let number = "";

export function startAdmin() {
  stopAdmin();
  attempt(listDevices);
  look();
}

export function stopAdmin() {
  clearTimeout(timer);
  timer = 0;
  show(null);
}

/**
 * Asks for a waiting device again and again, only while the page is visible.
 */
async function look() {
  timer = setTimeout(look, askWait);
  if (document.hidden) {
    return;
  }
  try {
    const response = await call("api/admin/request");
    if (timer) {
      show(response.status === 204 ? null : await response.json());
    }
  } catch {
    show(null);
  }
}

/**
 * Writes only for a new request, so a screen reader does not repeat itself.
 */
function show(request) {
  element("request").hidden = !request;
  if (request && request.number !== number) {
    element("request-text").textContent = `${request.name}, number ${request.number}. Accept only if the device shows the same number.`;
  }
  number = request?.number ?? "";
}

async function listDevices() {
  const devices = await (await call("api/admin/devices")).json();
  element("device-list").replaceChildren(...devices.map(({ name, role }) => {
    const item = document.createElement("li");
    const title = document.createElement("span");
    title.textContent = `${name}, ${role}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove ${name}`);
    remove.addEventListener("click", () => {
      if (confirm(`Remove ${name}?`)) {
        attempt(async () => {
          await post("api/admin/remove", { name });
          await listDevices();
          element("devices-title").focus();
        });
      }
    });
    item.append(title, remove);
    return item;
  }));
}

function answer(path, body) {
  attempt(async () => {
    await post(path, body);
    show(null);
    await listDevices();
  });
}

for (const button of document.querySelectorAll("[data-accept]")) {
  button.addEventListener("click", () => {
    const role = button.dataset.accept;
    if (role !== "admin" || confirm("An admin has full control of the Pi. Accept as admin?")) {
      answer("api/admin/accept", { number, role });
    }
  });
}
element("reject").addEventListener("click", () => answer("api/admin/reject", { number }));
