const limit = 1200;

/**
 * The picture as a JPEG of at most 1200 pixels a side. The screen of the deck
 * skips covers over 2000 pixels.
 */
export async function toCover(picture) {
  const image = await createImageBitmap(picture);
  const scale = Math.min(1, limit / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be read."))), "image/jpeg", 0.9));
}
