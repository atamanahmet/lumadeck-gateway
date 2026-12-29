import { call, putFile } from "./request.js";

const query = (path, album) => `${path}?album=${encodeURIComponent(album)}`;

export const albums = async () => (await call("api/albums")).json();
export const files = async (album) => (await call(query("api/files", album))).json();

export const coverBlob = async (album) => (await call(query("api/cover", album))).blob();

/**
 * The cover of a folder as a data address. name picks another picture of it.
 */
export async function cover(album, name) {
  const path = name ? `${query("api/cover-file", album)}&name=${encodeURIComponent(name)}` : query("api/cover", album);
  const blob = await (await call(path)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function upload(album, name, file, onProgress) {
  return putFile(`api/music/${encodeURIComponent(album)}/${encodeURIComponent(name)}`, file, onProgress);
}
