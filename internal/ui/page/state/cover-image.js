const coverSide = 1200;

/**
 * The area of the picture as a JPEG of at most side pixels.
 */
async function toJpeg(picture, side, area) {
  const image = await createImageBitmap(picture);
  const { x, y, width, height } = area ?? { x: 0, y: 0, width: image.width, height: image.height };
  const scale = Math.min(1, side / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d").drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be read."))), "image/jpeg", 0.9));
}

/**
 * The screen of the deck skips covers over 2000 pixels.
 */
export const toCover = (picture) => toJpeg(picture, coverSide);

export const cutPage = (picture, area, side) => toJpeg(picture, side, area);

export const measure = (picture) => createImageBitmap(picture);
