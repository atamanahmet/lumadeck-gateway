const units = ["B", "KB", "MB", "GB", "TB"];

/**
 * A size in the units of the SD card label, 1 GB is a thousand million bytes.
 */
export function sizeText(bytes) {
  const step = bytes < 1000 ? 0 : Math.min(units.length - 1, Math.floor(Math.log10(bytes) / 3));
  const value = bytes / 1000 ** step;
  return `${value < 10 && step ? value.toFixed(1) : Math.round(value)} ${units[step]}`;
}

/**
 * The free space of the deck. used is the taken share from 0 to 1, or null when
 * there is nothing to draw.
 */
export function createStorage(fetchStorage, onChange) {
  let view = { text: "Loading", used: null };

  function keep(next) {
    view = next;
    onChange();
  }

  async function load() {
    try {
      const { free, total } = await fetchStorage();
      keep({ text: `${sizeText(free)} free of ${sizeText(total)}`, used: (total - free) / total });
    } catch (error) {
      if (error.status !== 404) {
        keep({ text: "The free space could not be read. Open this page again.", used: null });
        throw error;
      }
      keep({ text: "The gateway needs an update to show the free space.", used: null });
    }
  }

  return { load, view: () => view };
}
