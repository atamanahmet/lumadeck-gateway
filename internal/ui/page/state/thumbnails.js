const folder = "thumbnails";

const keyOf = ({ name, size }) => `${folder}/${name}?size=${size}`;

/**
 * Keeps one still image per animation. Images are saved on the device, so each
 * is fetched once. The saved ones of removed animations are deleted.
 */
export function createThumbnails(fetchThumbnail, onChange, openStore = () => caches.open("lumadeck-thumbnails")) {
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

  async function prune(store, keys) {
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

  async function load(store, animation) {
    const key = keyOf(animation);
    if (loaded.has(key)) {
      return;
    }
    const saved = await store?.match(key);
    const data = saved ? await saved.text() : await fetchThumbnail(animation.name);
    loaded.set(key, `data:image/gif;base64,${data}`);
    onChange();
    if (!saved) {
      await store?.put(key, new Response(data));
    }
  }

  async function refresh(animations) {
    const store = await open();
    await prune(store, animations.map(keyOf)).catch(() => {});
    for (const animation of animations) {
      await load(store, animation).catch(() => {});
    }
  }

  /**
   * Loads what is missing when the list changes. A null list loads nothing, and
   * the next list tries the failed ones again.
   */
  function sync(animations) {
    const key = animations ? JSON.stringify(animations.map(keyOf)) : "";
    if (key !== wanted) {
      wanted = key;
      if (animations) {
        queue = queue.then(() => refresh(animations));
      }
    }
    return queue;
  }

  return { sync, source: (animation) => loaded.get(keyOf(animation)) ?? "" };
}
