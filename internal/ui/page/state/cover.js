/**
 * Fetches the cover once per disc and release.
 */
export function createCoverLoader(fetchCover, onChange) {
  let wanted = "";
  let source = "";

  async function load(disc) {
    const key = disc?.has_cover ? `${disc.disc_id} ${disc.album?.release}` : "";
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
      const { mime, data } = await fetchCover();
      if (key === wanted) {
        source = `data:${mime};base64,${data}`;
        onChange();
      }
    } catch {
      wanted = "";
    }
  }

  return { load, source: () => source };
}
