const database = "lumadeck-fonts";
const table = "fonts";

const result = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/**
 * The font files of this device, kept in IndexedDB.
 */
export function createFontStore() {
  let opened = null;

  function open() {
    opened ??= (async () => {
      const request = indexedDB.open(database, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(table, { keyPath: "id" });
      return result(request);
    })();
    return opened;
  }

  /**
   * Resolves only when the change is written, so a full disk is reported.
   */
  async function write(change) {
    const transaction = (await open()).transaction(table, "readwrite");
    change(transaction.objectStore(table));
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
  }

  return {
    all: async () => result((await open()).transaction(table).objectStore(table).getAll()),
    put: (font) => write((store) => store.put(font)),
    remove: (id) => write((store) => store.delete(id)),
  };
}
