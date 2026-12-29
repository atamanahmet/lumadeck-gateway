import { coverKey } from "./covers.js";
import { createImageCache } from "./images.js";

const size = 128;

/**
 * The middle square of the picture as a small JPEG data address.
 */
async function shrinkCover(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  canvas.getContext("2d").drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

/**
 * One small cover per album folder and cover version, shrunk once on the device.
 * A full cover already saved on the device is not fetched again.
 */
export function createCoverThumbs(fetchCover, {
  shrink = shrinkCover,
  openStore = () => caches.open("lumadeck-cover-thumbs"),
  openFull = () => caches.open("lumadeck-covers"),
} = {}) {
  return createImageCache({
    keyOf: coverKey,
    async fetchImage(item) {
      const full = await openFull().then((store) => store.match(coverKey(item))).catch(() => undefined);
      return shrink(full ? await full.text() : await fetchCover(item.folder, item.file));
    },
    toSource: (data) => data,
    onChange: () => {},
    openStore,
    prune: true,
  });
}
