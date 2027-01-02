export const joinPath = (folder, name) => (folder ? `${folder}/${name}` : name);

export const parentOf = (path) => path.slice(0, Math.max(0, path.lastIndexOf("/")));

/**
 * The part of a name before its ending. A folder or a hidden file is all stem.
 */
export function stemLength(name, dir) {
  const dot = name.lastIndexOf(".");
  return !dir && dot > 0 ? dot : name.length;
}

export const endingChanged = (before, after) =>
  before.slice(stemLength(before, false)).toLowerCase() !== after.slice(stemLength(after, false)).toLowerCase();

const byName = new Intl.Collator(undefined, { numeric: true });
const sorted = (entries) => entries.toSorted((a, b) => b.dir - a.dir || byName.compare(a.name, b.name));

/**
 * All entries of a folder, asked page by page.
 */
export async function listFolder(api, folder) {
  const entries = [];
  let page;
  do {
    page = await api.files(folder, entries.length);
    entries.push(...page.entries);
  } while (entries.length < page.total && page.entries.length);
  return sorted(entries);
}

/**
 * One open folder of the deck and its selection. It loads when watched and after
 * each action, never by itself.
 */
export function createFileBrowser(api, onChange) {
  let folder = "";
  let entries = null;
  let note = "Loading";
  let watched = false;
  let asked = 0;
  const selected = new Set();

  async function load() {
    const mine = ++asked;
    const wanted = folder;
    try {
      const found = await listFolder(api, wanted);
      if (mine !== asked) {
        return;
      }
      entries = found.map((entry) => ({ ...entry, path: joinPath(wanted, entry.name) }));
      for (const path of selected) {
        if (!entries.some((entry) => entry.path === path)) {
          selected.delete(path);
        }
      }
      note = entries.length ? "" : "This folder is empty.";
    } catch (error) {
      if (mine !== asked) {
        return;
      }
      if (error.code === "no_such_file" && wanted) {
        await open("");
        return;
      }
      entries = null;
      selected.clear();
      note = error.message;
    }
    onChange();
  }

  function open(next) {
    folder = next;
    entries = null;
    note = "Loading";
    selected.clear();
    const done = load();
    onChange();
    return done;
  }

  /**
   * Runs one command and loads the folder again, also when it failed.
   */
  async function act(command) {
    let problem = "";
    try {
      await command();
    } catch (error) {
      problem = error.message;
    }
    await load();
    if (problem) {
      note = problem;
      onChange();
    }
  }

  function watch(on) {
    if (on === watched) {
      return;
    }
    watched = on;
    if (on) {
      load();
    } else {
      asked += 1;
      entries = null;
      note = "Loading";
      selected.clear();
    }
  }

  function toggle(path, on) {
    if (on) {
      selected.add(path);
    } else {
      selected.delete(path);
    }
    onChange();
  }

  return {
    watch,
    open,
    toggle,
    list: (wanted) => listFolder(api, wanted),
    rename: (path, name) => act(() => api.rename(path, name)),
    move: (paths, to) => act(() => api.move(paths, to)),
    mkdir: (name) => act(() => api.mkdir(joinPath(folder, name))),
    remove: (paths) => act(() => api.remove(paths)),
    view: () => ({ folder, note, selected: [...selected], entries }),
  };
}
