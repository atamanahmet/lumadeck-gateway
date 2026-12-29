/**
 * Keeps one image per item, saved on the device so each is fetched once. With
 * prune, saved images of items that left the list are deleted.
 */
export function createImageCache({ keyOf, fetchImage, toSource, onChange, openStore, prune }) {
  const loaded = new Map();
  let wanted = "";
  let queue = Promise.resolve();

  async function open() {
    try {
      return await openStore();
    } catch {
      return null;
    }
  }

  async function drop(store, keys) {
    for (const key of loaded.keys()) {
      if (!keys.includes(key)) {
        loaded.delete(key);
      }
    }
    for (const request of (await store?.keys()) ?? []) {
      if (!keys.some((key) => request.url.endsWith(`/${key}`))) {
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

  async function refresh(items) {
    const store = await open();
    if (prune) {
      await drop(store, items.map(keyOf)).catch(() => {});
    }
    for (const item of items) {
      await load(store, item).catch(() => {});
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
      if (items) {
        queue = queue.then(() => refresh(items));
      }
    }
    return queue;
  }

  return { sync, source: (item) => loaded.get(keyOf(item)) ?? "" };
}
