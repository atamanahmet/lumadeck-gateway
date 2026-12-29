const id = "lumadeck-music";

/**
 * Only some browsers, Chrome and Edge among them, can open a picker where it was
 * last used.
 */
export const remembersFolder = (scope = globalThis) => "showOpenFilePicker" in scope && "showDirectoryPicker" in scope;

/**
 * Null when the user closes the picker.
 */
async function orCancel(pick) {
  try {
    return await pick();
  } catch (error) {
    if (error.name === "AbortError") {
      return null;
    }
    throw error;
  }
}

/**
 * Every file under a folder, with its path as a folder input gives it.
 */
async function filesUnder(folder, path) {
  const files = [];
  for await (const entry of folder.values()) {
    const inner = `${path}/${entry.name}`;
    if (entry.kind === "directory") {
      files.push(...await filesUnder(entry, inner));
    } else {
      files.push(Object.defineProperty(await entry.getFile(), "webkitRelativePath", { value: inner }));
    }
  }
  return files;
}

export const pickFiles = (scope = globalThis) => orCancel(async () => {
  const handles = await scope.showOpenFilePicker({ id, multiple: true });
  return Promise.all(handles.map((handle) => handle.getFile()));
});

export const pickFolder = (scope = globalThis) => orCancel(async () => {
  const root = await scope.showDirectoryPicker({ id });
  const files = await filesUnder(root, root.name);
  return files.sort((a, b) => a.webkitRelativePath.localeCompare(b.webkitRelativePath));
});
