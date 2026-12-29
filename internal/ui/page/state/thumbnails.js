import { createImageCache } from "./images.js";

/**
 * One still image per animation.
 */
export function createThumbnails(fetchThumbnail, onChange, openStore = () => caches.open("lumadeck-thumbnails")) {
  return createImageCache({
    keyOf: ({ name, size }) => `thumbnails/${name}?size=${size}`,
    fetchImage: ({ name }) => fetchThumbnail(name),
    toSource: (data) => `data:image/gif;base64,${data}`,
    onChange,
    openStore,
    prune: true,
  });
}
