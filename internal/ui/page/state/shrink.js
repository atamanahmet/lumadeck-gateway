const shortSide = 240;

const startWorker = () => new Worker(new URL("../vendor/gif-shrink/worker.js", import.meta.url), { type: "module" });

/**
 * Shrinks one GIF in its own worker. The bytes are copied to the worker, so they
 * stay usable when this fails.
 */
export function shrinkGif(bytes, onProgress, createWorker = startWorker) {
  return new Promise((resolve, reject) => {
    const worker = createWorker();
    const end = (settle, value) => {
      worker.terminate();
      settle(value);
    };
    worker.onmessage = ({ data }) => {
      if (data.type === "progress") {
        onProgress(data.done, data.total);
      } else if (data.type === "done") {
        end(resolve, data);
      } else {
        end(reject, new Error(data.message));
      }
    };
    worker.onerror = (event) => {
      event.preventDefault?.();
      end(reject, new Error(event.message || "the shrinking did not start"));
    };
    worker.postMessage({ bytes, shortSide });
  });
}
