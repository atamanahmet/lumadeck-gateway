import { shrinkGif } from "./shrink.js";

/**
 * Takes {bytes, shortSide} and posts progress, then done or error.
 */
self.onmessage = ({ data }) => {
  try {
    const result = shrinkGif(data.bytes, {
      shortSide: data.shortSide,
      onProgress: (done, total) => self.postMessage({ type: "progress", done, total }),
    });
    self.postMessage({ type: "done", ...result }, [result.bytes.buffer]);
  } catch (error) {
    self.postMessage({ type: "error", message: error.message });
  }
};
