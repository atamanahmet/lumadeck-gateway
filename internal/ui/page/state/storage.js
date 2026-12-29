const steps = { KB: 1, MB: 2, GB: 3, TB: 4 };

/**
 * A size in the chosen unit. 1 GB is a thousand million bytes, as on the label
 * of an SD card.
 */
export function sizeText(bytes, unit) {
  const value = bytes / 1000 ** steps[unit];
  return `${value.toLocaleString("en", { maximumFractionDigits: value < 1 ? 3 : 1 })} ${unit}`;
}

/**
 * The free space of the deck. used is the taken share from 0 to 1, or null when
 * there is nothing to draw.
 */
export function createStorage(fetchStorage, onChange) {
  let space = null;
  let note = "Loading";

  function keep(next, text = "") {
    space = next;
    note = text;
    onChange();
  }

  async function load() {
    try {
      keep(await fetchStorage());
    } catch (error) {
      if (error.status !== 404) {
        keep(null, "The free space could not be read. Open this page again.");
        throw error;
      }
      keep(null, "The gateway needs an update to show the free space.");
    }
  }

  function view(unit) {
    if (!space) {
      return { text: note, used: null };
    }
    const { free, total } = space;
    return { text: `${sizeText(free, unit)} free of ${sizeText(total, unit)}`, used: (total - free) / total };
  }

  return { load, view };
}
