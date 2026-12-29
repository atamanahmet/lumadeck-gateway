import * as deck from "../gateway/deck.js";

const askWait = 3000;

/**
 * Keeps the waiting request and the device list of an admin.
 */
export function createAdmin({ onRequest, onDevices, attempt }) {
  let timer = 0;

  /**
   * Asks for a waiting device again and again, only while the page is visible.
   */
  async function look() {
    timer = setTimeout(look, askWait);
    if (document.hidden) {
      return;
    }
    try {
      const request = await deck.pendingRequest();
      if (timer) {
        onRequest(request);
      }
    } catch {
      onRequest(null);
    }
  }

  async function list() {
    onDevices(await deck.devices());
  }

  function stop() {
    clearTimeout(timer);
    timer = 0;
    onRequest(null);
    onDevices(null);
  }

  function start() {
    stop();
    attempt(list);
    look();
  }

  function change(action) {
    attempt(async () => {
      await action();
      await list();
    });
  }

  function answer(action) {
    change(async () => {
      await action();
      onRequest(null);
    });
  }

  return {
    start,
    stop,
    accept: (number, role) => answer(() => deck.accept(number, role)),
    reject: (number) => answer(() => deck.reject(number)),
    remove: (name) => change(() => deck.removeDevice(name)),
  };
}
