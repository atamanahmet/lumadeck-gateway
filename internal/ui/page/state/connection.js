import { getSession, join, openEvents } from "../gateway/session.js";

const retryWait = 3000;
const acceptWait = 2000;
const requestLife = 120000;

/**
 * Keeps the login and the event stream, and reports what changes.
 */
export function createConnection({ onJoined, onUnpaired, onPlayer, onScreen, onLink, onLive, onStatus, onWaiting }) {
  let events = null;
  let retry = 0;
  let waitingUntil = 0;

  function again(wait) {
    clearTimeout(retry);
    retry = setTimeout(start, wait);
  }

  async function start() {
    clearTimeout(retry);
    try {
      const session = await getSession();
      if (session) {
        waitingUntil = 0;
        onWaiting("");
        onJoined(session);
        listen();
      } else {
        unpaired();
      }
    } catch {
      onStatus("Cannot reach the gateway");
      again(retryWait);
    }
  }

  /**
   * While a request waits, asks again until it is accepted or has run out.
   */
  function unpaired() {
    events?.close();
    onStatus("");
    onUnpaired();
    if (Date.now() < waitingUntil) {
      again(acceptWait);
    } else if (waitingUntil) {
      waitingUntil = 0;
      onWaiting("Not accepted. Ask again.");
    }
  }

  /**
   * The browser reconnects by itself, except after a refusal.
   */
  function listen() {
    events?.close();
    events = openEvents();
    events.addEventListener("open", () => {
      onStatus("");
      onLive();
    });
    events.addEventListener("error", () => {
      onStatus("Reconnecting");
      if (events.readyState === EventSource.CLOSED) {
        again(retryWait);
      }
    });
    events.addEventListener("player", (event) => onPlayer(JSON.parse(event.data)));
    events.addEventListener("screen", (event) => onScreen(JSON.parse(event.data)));
    events.addEventListener("link", (event) => onLink(JSON.parse(event.data)));
  }

  async function ask(name) {
    const number = await join(name);
    onWaiting(`Your number is ${number}. Ask an admin to accept it.`);
    waitingUntil = Date.now() + requestLife;
    again(acceptWait);
  }

  document.addEventListener("unpaired", unpaired);
  return { start, ask };
}
