/**
 * The CD cover, saved on the device by disc and release.
 */
export function createCoverLoader(fetchCover, onChange, openStore = () => caches.open("lumadeck-disc-covers")) {
  let wanted = "";
  let source = "";

  async function fetched(key) {
    const store = await openStore().catch(() => null);
    const saved = await store?.match(key);
    if (saved) {
      return saved.text();
    }
    const { mime, data } = await fetchCover();
    const image = `data:${mime};base64,${data}`;
    await store?.put(key, new Response(image)).catch(() => {});
    return image;
  }

  async function load(disc) {
    const key = disc?.has_cover
      ? `disc-covers/${encodeURIComponent(disc.disc_id)}?release=${encodeURIComponent(disc.album?.release ?? "")}`
      : "";
    if (key === wanted) {
      return;
    }
    wanted = key;
    source = "";
    onChange();
    if (!key) {
      return;
    }
    try {
      const image = await fetched(key);
      if (key === wanted) {
        source = image;
        onChange();
      }
    } catch {
      wanted = "";
    }
  }

  return { load, source: () => source };
}
