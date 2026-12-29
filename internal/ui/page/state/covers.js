import { createImageCache } from "./images.js";

export const coverKey = ({ folder, cover }) => `covers/${encodeURIComponent(folder)}?v=${encodeURIComponent(cover)}`;

/**
 * One cover per album folder and cover version.
 */
export function createCovers(fetchCover, onChange, openStore = () => caches.open("lumadeck-covers")) {
  return createImageCache({
    keyOf: coverKey,
    fetchImage: ({ folder, file }) => fetchCover(folder, file),
    toSource: (data) => data,
    onChange,
    openStore,
    prune: true,
  });
}
