const speedInterval = 500;
const newWeight = 0.3;

export const percent = (part, whole) => (whole ? Math.min(100, Math.floor((part / whole) * 100)) : 100);

export const megabytesPerSecond = (bytesPerSecond) => `${(bytesPerSecond / 1e6).toFixed(1)} MB/s`;

/**
 * Counts the bytes of an upload plan. The speed is smoothed, changes at most
 * twice a second, and leaves out files that are not sent.
 */
export function createProgress(plan, now = () => performance.now()) {
  const all = plan.flatMap((entry) => (entry.cover ? [...entry.files, entry.cover] : entry.files));
  const total = all.reduce((sum, file) => sum + file.size, 0);
  let index = 0;
  let name = "";
  let size = 0;
  let loaded = 0;
  let done = 0;
  let open = false;
  let sent = 0;
  let speed = null;
  let mark = { at: now(), sent: 0 };

  function measure() {
    const at = now();
    const passed = at - mark.at;
    if (passed < speedInterval) {
      return;
    }
    const latest = ((sent - mark.sent) * 1000) / passed;
    speed = speed === null ? latest : speed * (1 - newWeight) + latest * newWeight;
    mark = { at, sent };
  }

  return {
    start(file) {
      index += 1;
      name = file.name;
      size = file.size;
      loaded = 0;
      open = true;
    },
    move(bytes) {
      const next = Math.min(bytes, size);
      sent += next - loaded;
      loaded = next;
    },
    end() {
      done += size;
      open = false;
    },
    view() {
      measure();
      return {
        name,
        index,
        count: all.length,
        filePercent: percent(loaded, size),
        totalPercent: percent(done + (open ? loaded : 0), total),
        speed,
      };
    },
  };
}
