/**
 * Keeps one image per item, saved on the device so each is fetched once. With
 * prune, saved images of items that left the list are deleted.
 */
export function createImageCache({ keyOf, fetchImage, toSource, onChange, openStore, prune }) {
  const loaded = new Map();
  const failed = new Set();
  const asking = new Set();
  const reading = new Set();
  let wanted = "";
  let queue = Promise.resolve();
  let fetches = Promise.resolve();
  let kept = "";

  async function open() {
    try {
      return await openStore();
    } catch {
      return null;
    }
  }

  /**
   * The key as the browser writes it into the address of a saved response.
   */
  function savedAs(key) {
    const { pathname, search } = new URL(key, "http://deck/");
    return pathname + search;
  }

  async function drop(store, keys) {
    for (const key of loaded.keys()) {
      if (!keys.includes(key)) {
        loaded.delete(key);
      }
    }
    const listed = keys.map(savedAs);
    for (const request of (await store?.keys()) ?? []) {
      if (!listed.some((path) => request.url.endsWith(path))) {
        await store.delete(request);
      }
    }
  }

  async function load(store, item) {
    const key = keyOf(item);
    if (loaded.has(key)) {
      return;
    }
    const saved = await store?.match(key);
    const data = saved ? await saved.text() : await fetchImage(item);
    loaded.set(key, toSource(data));
    onChange();
    if (!saved) {
      await store?.put(key, new Response(data));
    }
  }

  /**
   * Reads all saved images of the list together and redraws once. None of them
   * is pending while that runs.
   */
  async function restore(items) {
    const unread = items.filter((item) => !loaded.has(keyOf(item)));
    if (!unread.length) {
      return;
    }
    unread.forEach((item) => reading.add(keyOf(item)));
    const store = await open();
    await Promise.all(unread.map(async (item) => {
      const key = keyOf(item);
      try {
        const saved = await store?.match(key);
        if (saved) {
          loaded.set(key, toSource(await saved.text()));
        }
      } finally {
        reading.delete(key);
      }
    })).catch(() => {});
    onChange();
  }

  async function refresh(items) {
    const store = await open();
    if (prune) {
      await drop(store, items.map(keyOf)).catch(() => {});
    }
    for (const item of items) {
      await load(store, item).catch(() => {
        failed.add(keyOf(item));
        onChange();
      });
    }
  }

  /**
   * Loads what is missing when the list changes. A null list loads nothing, and
   * the next list tries the failed ones again.
   */
  function sync(items) {
    const key = items ? JSON.stringify(items.map(keyOf)) : "";
    if (key !== wanted) {
      wanted = key;
      failed.clear();
      if (items) {
        const restored = restore(items);
        queue = queue.then(() => restored).then(() => refresh(items));
      }
    }
    return queue;
  }

  /**
   * Loads one image. A saved one comes at once, fetches run one at a time and
   * are skipped when wanted() turns false. Returns the source, or "".
   */
  async function request(item, wanted = () => true) {
    const store = await open();
    const key = keyOf(item);
    if (loaded.has(key) || (await store?.match(key))) {
      await load(store, item).catch(() => {});
    } else {
      fetches = fetches.then(() => (wanted() ? load(store, item) : null)).catch(() => {});
      await fetches;
    }
    return loaded.get(key) ?? "";
  }

  /**
   * Loads one image of the list once. A failed one is not tried again until the
   * list changes.
   */
  function want(item) {
    const key = keyOf(item);
    if (loaded.has(key) || failed.has(key) || asking.has(key)) {
      return;
    }
    asking.add(key);
    queue = queue.then(async () => load(await open(), item)).catch(() => {
      failed.add(key);
      onChange();
    }).finally(() => asking.delete(key));
  }

  /**
   * Deletes the saved images of items that are not in the list.
   */
  async function keep(items) {
    const keys = items.map(keyOf);
    if (JSON.stringify(keys) !== kept) {
      kept = JSON.stringify(keys);
      await drop(await open(), keys).catch(() => {});
    }
  }

  /**
   * True while an image that is not saved is neither loaded nor failed.
   */
  const pending = (item) => ![loaded, failed, reading].some((known) => known.has(keyOf(item)));

  return { sync, request, want, keep, pending, source: (item) => loaded.get(keyOf(item)) ?? "" };
}
