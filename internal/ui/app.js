import { startAdmin, stopAdmin } from "./admin.js";
import { attempt, show } from "./notice.js";
import { playerEvent, resetPlayer } from "./player.js";
import { screenEvent, resetScreen } from "./screen.js";
import "./system.js";

const element = (id) => document.getElementById(id);
const retryWait = 3000;
const acceptWait = 2000;
const requestLife = 120000;

let events = null;
let retry = 0;
let waitingUntil = 0;

function status(text) {
  element("connection").textContent = text;
}

/**
 * Shows the join form or listens for events, as the login tells.
 */
async function start() {
  clearTimeout(retry);
  try {
    const response = await fetch("api/session");
    if (response.status === 401) {
      showPairing();
      return;
    }
    if (response.ok) {
      joined(await response.json());
      return;
    }
  } catch {
    status("Cannot reach the gateway");
  }
  retry = setTimeout(start, retryWait);
}

function joined(session) {
  waitingUntil = 0;
  element("waiting").textContent = "";
  document.body.dataset.role = session.role;
  element("music").hidden = false;
  element("power").hidden = false;
  element("devices").hidden = false;
  if (session.role === "admin") {
    startAdmin();
  }
  listen();
}

/**
 * While a request waits, asks again until it is accepted or has run out.
 */
function showPairing() {
  events?.close();
  stopAdmin();
  delete document.body.dataset.role;
  for (const id of ["music", "power", "devices", "request"]) {
    element(id).hidden = true;
  }
  status("Not paired");
  showServices({});
  element("pairing").hidden = false;
  if (Date.now() < waitingUntil) {
    retry = setTimeout(start, acceptWait);
  } else if (waitingUntil) {
    waitingUntil = 0;
    element("waiting").textContent = "Not accepted. Ask again.";
  }
}

function showServices(link) {
  element("player").hidden = link.player !== "up";
  element("screen").hidden = link.screen !== "up";
  if (link.player !== "up") {
    resetPlayer();
  }
  if (link.screen !== "up") {
    resetScreen();
  }
}

/**
 * The browser reconnects by itself, except after a refusal.
 */
function listen() {
  events?.close();
  element("pairing").hidden = true;
  events = new EventSource("api/events");
  events.addEventListener("open", () => status("Connected"));
  events.addEventListener("error", () => {
    status("Reconnecting");
    if (events.readyState === EventSource.CLOSED) {
      retry = setTimeout(start, retryWait);
    }
  });
  events.addEventListener("player", (event) => playerEvent(JSON.parse(event.data)));
  events.addEventListener("screen", (event) => screenEvent(JSON.parse(event.data)));
  events.addEventListener("link", (event) => {
    const link = JSON.parse(event.data);
    showServices(link);
    status(link.player === "up" || link.screen === "up" ? "Connected" : "Connected, player and screen are not running");
  });
}

element("join-form").addEventListener("submit", (event) => {
  event.preventDefault();
  attempt(async () => {
    const response = await fetch("api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: element("name").value }),
    });
    if (!response.ok) {
      show(await response.text());
      return;
    }
    const { number } = await response.json();
    element("waiting").textContent = `Your number is ${number}. Ask an admin to accept it.`;
    waitingUntil = Date.now() + requestLife;
    clearTimeout(retry);
    retry = setTimeout(start, acceptWait);
  });
});
document.addEventListener("unpaired", showPairing);
start();
