export const switchedTypes = ["flac", "mp3", "wav", "ogg", "opus", "m4a", "aac"];
export const alwaysAllowed = ["jpg", "jpeg", "png", "lrc"];

export const endingOf = (name) => (name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "");

const hidden = (file) => (file.webkitRelativePath || file.name).split("/").some((part) => part.startsWith("."));

/**
 * Splits picked files by the upload types. Pictures and lyrics always pass, hidden files are
 * left to the planner, and an unknown list refuses nothing.
 */
export function splitAllowed(files, types) {
  const allowed = types && new Set([...types, ...alwaysAllowed]);
  const refused = allowed ? files.filter((file) => !hidden(file) && !allowed.has(endingOf(file.name))) : [];
  return { accepted: files.filter((file) => !refused.includes(file)), refused };
}

/**
 * The upload types of the deck. types is null until read, or when the gateway
 * has none. A failed save restores the list and says so.
 */
export function createUploadTypes(api, onChange) {
  let view = { types: null, note: "", saving: false };

  function keep(changes) {
    view = { ...view, ...changes };
    onChange();
  }

  async function load() {
    try {
      const types = (await api.settings()).upload_types ?? null;
      keep({ types });
    } catch {
      keep({});
    }
    return view.types;
  }

  async function set(types) {
    const before = view.types;
    keep({ types, note: "", saving: true });
    try {
      await api.setUploadTypes(types);
      keep({ saving: false });
    } catch (error) {
      const why = error.status === 400 ? "The deck does not accept that." : error.message.trim();
      keep({ types: before, saving: false, note: `Not saved. ${why}` });
    }
  }

  return { load, set, view: () => view };
}
