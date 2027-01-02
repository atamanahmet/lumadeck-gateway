import { sizeText } from "./storage.js";

const names = { player: "Player", mpv: "Sound (mpv)", screen: "Screen", gateway: "Gateway" };
const states = { live: "Live", dropped: "Dropped", missing: "Missing" };
const wait = 5000;
const toggles = { live: "stop", dropped: "start" };
const none = "\u2013";

function upText(seconds) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) {
    return `${Math.floor(hours / 24)} d ${hours % 24} h`;
  }
  if (hours) {
    return `${hours} h ${minutes % 60} m`;
  }
  return minutes ? `${minutes} m` : `${Math.floor(seconds)} s`;
}

/**
 * The CPU share in percent between two replies, or null without an earlier
 * sample of the same run of the service.
 */
function cpuShare(service, reply, before) {
  const old = before?.services.find(({ name }) => name === service.name);
  if (service.state !== "live" || old?.state !== "live" || service.up_s < old.up_s || reply.at_s <= before.at_s) {
    return null;
  }
  return (service.cpu_s - old.cpu_s) / (reply.at_s - before.at_s) * 100;
}

const cpuText = (share) => (share === null ? none : `${share.toFixed(1)} %`);

/**
 * The sum over the live services. CPU is a dash until each of them has a share.
 */
function total(services, reply, before) {
  const live = services.filter(({ state }) => state === "live");
  const shares = live.map((service) => cpuShare(service, reply, before));
  const known = shares.length && !shares.includes(null);
  return {
    cpu: cpuText(known ? shares.reduce((sum, share) => sum + share) : null),
    ram: live.length ? sizeText(live.reduce((sum, { rss_bytes }) => sum + rss_bytes, 0), "MB") : none,
  };
}

function row(service, reply, before) {
  const live = service.state === "live";
  return {
    name: service.name,
    title: names[service.name],
    status: service.state,
    state: states[service.state] ?? service.state,
    up: live ? upText(service.up_s) : none,
    cpu: cpuText(cpuShare(service, reply, before)),
    ram: live ? sizeText(service.rss_bytes, "MB") : none,
    restarts: String(service.restarts),
    toggle: service.name === "gateway" ? null : (toggles[service.state] ?? null),
    canRestart: service.state === "live" || (service.name === "gateway" && service.state !== "missing"),
  };
}

/**
 * The services of the deck, asked again every few seconds while watched.
 * rows is null until the first reply, old is true after a failed request.
 */
export function createServices(api, onChange, later = setTimeout) {
  let watched = false;
  let asking = false;
  let timer = 0;
  let again = false;
  const pending = new Set();
  let last = null;
  let view = { rows: null, note: "Loading", old: false };

  function failure(error) {
    if (error.status === 404) {
      return "The gateway needs an update to show the status.";
    }
    return view.rows ? "Cannot read the status. The values shown are old." : "Cannot read the status. Trying again.";
  }

  async function ask() {
    clearTimeout(timer);
    if (asking) {
      return;
    }
    again = false;
    asking = true;
    let reply = null;
    let problem = null;
    try {
      reply = await api.services();
    } catch (error) {
      problem = error;
    }
    asking = false;
    if (!watched) {
      return;
    }
    if (reply) {
      const known = reply.services.filter(({ name }) => name in names);
      const rows = known.map((service) => row(service, reply, last));
      view = { rows, total: total(known, reply, last), note: "", old: false };
      last = reply;
    } else {
      view = { ...view, note: failure(problem), old: view.rows !== null };
    }
    timer = later(ask, again ? 0 : wait);
    onChange();
  }

  /**
   * Starts or stops asking. Stopping forgets the values, so none are shown late.
   */
  function watch(on) {
    if (on === watched) {
      return;
    }
    watched = on;
    if (on) {
      ask();
    } else {
      clearTimeout(timer);
      last = null;
      view = { rows: null, note: "Loading", old: false };
    }
  }

  /**
   * Sends "restart", "stop" or "start" and asks for the status right after. A
   * restarting gateway may drop the connection before it replies.
   */
  async function command(name, action) {
    pending.add(name);
    onChange();
    try {
      await api.command(name, action);
    } catch (error) {
      if (name !== "gateway" || error.status) {
        throw error;
      }
    } finally {
      pending.delete(name);
      onChange();
      if (watched) {
        again = true;
        ask();
      }
    }
  }

  const shown = () => ({ ...view, rows: view.rows?.map((each) => ({ ...each, pending: pending.has(each.name) })) ?? null });

  return { watch, command, view: shown };
}
