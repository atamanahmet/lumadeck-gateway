import { createUploadQueue } from "../state/upload-queue.js";
import { call, putFile } from "./request.js";

const query = (path, album) => `${path}?album=${encodeURIComponent(album)}`;

export const albums = async () => (await call("api/albums")).json();
export const files = async (album) => (await call(query("api/files", album))).json();

/**
 * The cover of a folder. name picks another picture of it.
 */
export async function coverBlob(album, name) {
  const path = name ? `${query("api/cover-file", album)}&name=${encodeURIComponent(name)}` : query("api/cover", album);
  return (await call(path)).blob();
}

/**
 * The cover of a folder as a data address.
 */
export async function cover(album, name) {
  const blob = await coverBlob(album, name);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export const upload = createUploadQueue((album, name, file, onProgress, replace) => {
  const folder = album ? `${encodeURIComponent(album)}/` : "";
  return putFile(`api/music/${folder}${encodeURIComponent(name)}${replace ? "?replace=true" : ""}`, file, onProgress);
});
