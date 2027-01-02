import { createLatest } from "./latest.js";

const defaults = { min_db: -60, max_db: 0 };

/**
 * The dB of the volume bar's lowest and highest points. call({}) reads them,
 * call(range) sets them. The value is null while unknown. A change applies at
 * once and stays unsaved until save(), revert() sets the saved one again.
 */
export function createVolumeRange(call, onChange) {
  let range = null;
  let saved = null;
  let note = "";

  async function read() {
    try {
      return await call({});
    } catch (error) {
      note = error.message;
      return null;
    }
  }

  const latest = createLatest(async (wanted) => {
    try {
      await call(wanted);
      range = wanted;
      note = "";
    } catch (error) {
      range = error.code === "unknown_command" ? null : await read();
      note = error.message;
    }
  }, onChange);

  const shown = () => latest.value() ?? range;

  const differ = (a, b) => a.min_db !== b.min_db || a.max_db !== b.max_db;
  const dirty = () => Boolean(saved && shown() && differ(saved, shown()));

  async function load() {
    note = "";
    const edited = dirty();
    const found = await read();
    if (latest.value() === null) {
      range = found;
      saved = edited ? saved : found;
    }
    onChange();
  }

  function send(next) {
    const now = shown();
    if (now && differ(now, next)) {
      latest.set(next);
    }
    onChange();
  }

  /**
   * Sets one end. It stops one dB short of the other end.
   */
  function set(key, value) {
    const next = { ...shown(), [key]: value };
    if (next.min_db >= next.max_db) {
      next[key] = key === "min_db" ? next.max_db - 1 : next.min_db + 1;
    }
    send(next);
  }

  function save() {
    saved = shown();
    onChange();
  }

  return {
    load,
    set,
    save,
    reset: () => send({ ...defaults }),
    revert: () => saved && send(saved),
    view: () => ({ range: shown(), note, dirty: dirty() }),
  };
}
