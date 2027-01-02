/**
 * Deletes every picture this device saved from the deck. Fonts and settings are
 * not in the browser cache, so they stay.
 */
export async function clearSavedImages(storage = caches) {
  const names = await storage.keys();
  await Promise.all(names.filter((name) => name.startsWith("lumadeck-")).map((name) => storage.delete(name)));
}
