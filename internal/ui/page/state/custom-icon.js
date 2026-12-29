const limit = 64 * 1024;
const types = ["image/svg+xml", "image/png"];

async function decodeImage(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
}

/**
 * An uploaded icon as a data address. Throws the reason when it cannot be used.
 */
export async function readIcon(file, decode = decodeImage) {
  if (!types.includes(file.type)) {
    throw new Error("Pick an SVG or PNG file.");
  }
  if (file.size > limit) {
    throw new Error("The icon must be 64 KB or smaller.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const source = `data:${file.type};base64,${btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))}`;
  try {
    await decode(source);
  } catch {
    throw new Error("The browser cannot read this picture.");
  }
  return source;
}
