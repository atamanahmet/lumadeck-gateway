const picture = /\.(jpe?g|png)$/i;
const smallBytes = 4 * 1024 * 1024;
const busy = 503;
const retryPause = 5000;

export const waitingText = "Waiting for another upload to finish.";

const later = () => new Promise((resolve) => setTimeout(resolve, retryPause));

/**
 * Wraps send in two lanes, as the gateway takes one small upload beside one
 * other. Small pictures use the first, songs and large pictures the second, one
 * at a time in each. A busy gateway is asked again after a pause, at most
 * "retries" times. onWait tells a caller when its file starts or stops waiting.
 */
export function createUploadQueue(send, { pause = later, retries = 12 } = {}) {
  const small = { queue: [], running: false };
  const other = { queue: [], running: false };

  function mark(job, waiting) {
    if (job.waiting !== waiting) {
      job.waiting = waiting;
      job.onWait?.(waiting);
    }
  }

  async function drain(lane) {
    lane.running = true;
    while (lane.queue.length) {
      const job = lane.queue.find(({ name }) => picture.test(name)) ?? lane.queue[0];
      mark(job, false);
      try {
        await send(...job.args);
        job.resolve();
      } catch (error) {
        if (error.status === busy && job.left > 0) {
          job.left -= 1;
          mark(job, true);
          await pause();
          continue;
        }
        job.reject(error);
      }
      lane.queue.splice(lane.queue.indexOf(job), 1);
    }
    lane.running = false;
  }

  return (album, name, file, onProgress, onWait, ...more) => new Promise((resolve, reject) => {
    const lane = picture.test(name) && file.size <= smallBytes ? small : other;
    const job = { name, args: [album, name, file, onProgress, ...more], onWait, waiting: false, left: retries, resolve, reject };
    lane.queue.push(job);
    if (lane.running) {
      mark(job, true);
    } else {
      drain(lane);
    }
  });
}
