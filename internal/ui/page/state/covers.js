import { createImageCache } from "./images.js";

/**
 * One cover per album folder and cover version.
 */
export function createCovers(fetchCover, onChange, openStore = () => caches.open("lumadeck-covers")) {
  return createImageCache({
    keyOf: ({ folder, cover }) => `covers/${encodeURIComponent(folder)}?v=${encodeURIComponent(cover)}`,
    fetchImage: ({ folder }) => fetchCover(folder),
    toSource: (data) => data,
    onChange,
    openStore,
    prune: true,
  });
}
