const key = "lumadeck-preferences";
const defaults = { albumNames: "tag", tapPlays: "list", albumView: "grid", volumeIcon: "wave", wheelVolume: "on", lyricsOffsetMs: null, capMarker: "numbered", customIcon: "", barSize: "medium", storageUnit: "GB", coverChoice: {}, albumTitles: {},
  headingSize: 100, headingWeight: "700", headingStyle: "normal", bodySize: 100, bodyWeight: "400", bodyStyle: "normal" };

/**
 * The choices of this device. They last until the page closes when the browser
 * refuses storage.
 */
export function createPreferences(openStorage = () => localStorage) {
  let values = read();

  function read() {
    try {
      return { ...defaults, ...JSON.parse(openStorage().getItem(key)) };
    } catch {
      return { ...defaults };
    }
  }

  function set(name, value) {
    if (values[name] === value) {
      return;
    }
    values = { ...values, [name]: value };
    try {
      openStorage().setItem(key, JSON.stringify(values));
    } catch {
      return;
    }
  }

  return { set, values: () => values };
}
