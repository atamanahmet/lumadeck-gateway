/**
 * The gateway settings an admin can change. The value is null until loaded.
 */
export function createNetwork(api, onChange) {
  let compression = null;

  function keep(value) {
    compression = value;
    onChange();
  }

  async function load() {
    keep((await api.settings()).compression);
  }

  async function setCompression(on) {
    const before = compression;
    keep(on);
    try {
      await api.setCompression(on);
    } catch (error) {
      keep(before);
      throw error;
    }
  }

  return { load, setCompression, compression: () => compression };
}
