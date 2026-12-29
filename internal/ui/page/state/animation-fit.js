import { shrinkGif } from "./shrink.js";

const screenSide = 480;
const screenBytes = 4 * 1024 * 1024;
const libraryBytes = 64 * 1024 * 1024;

const mebibytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MiB`;

/**
 * The picture size from the GIF header, or nothing for another file.
 */
function sizeOf(bytes) {
  if (bytes.length < 10 || String.fromCharCode(...bytes.subarray(0, 4)) !== "GIF8") {
    return {};
  }
  return { width: bytes[6] | (bytes[7] << 8), height: bytes[8] | (bytes[9] << 8) };
}

/**
 * Why the screen would refuse the picture, or nothing when it fits.
 */
function misfit({ bytes, width, height }) {
  if (width > screenSide || height > screenSide) {
    return `it is ${width} x ${height}, the screen takes up to ${screenSide} x ${screenSide}`;
  }
  if (bytes.length > screenBytes) {
    return `it is ${mebibytes(bytes.length)}, the screen takes up to ${mebibytes(screenBytes)}`;
  }
  return "";
}

/**
 * Picks the original or the shrunk GIF. shrunk is null when shrinking failed.
 */
function chooseUpload(original, shrunk) {
  if (!shrunk) {
    return original;
  }
  const smaller = shrunk.bytes.length < original.bytes.length;
  return smaller || misfit(original) ? shrunk : original;
}

/**
 * The bytes to upload for a picked file. Shows the shrinking, and says why a
 * GIF cannot go to the screen.
 */
export async function prepareAnimation(file, report, shrink = shrinkGif) {
  if (file.size > libraryBytes) {
    throw new Error(`This GIF is ${mebibytes(file.size)}. The limit is ${mebibytes(libraryBytes)}.`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const original = { bytes, ...sizeOf(bytes) };
  const progress = (done, total) => report(`Shrinking, ${Math.floor((done / total) * 100)} percent`);
  progress(0, 1);
  let shrunk = null;
  let failure = "";
  try {
    shrunk = await shrink(bytes, progress);
  } catch (error) {
    failure = ` Shrinking failed: ${error.message}.`;
  }
  const chosen = chooseUpload(original, shrunk);
  const reason = misfit(chosen);
  if (reason) {
    throw new Error(`This GIF cannot be shown: ${reason}.${failure}`);
  }
  return chosen.bytes;
}
