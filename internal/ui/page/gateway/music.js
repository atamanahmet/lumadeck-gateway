import { call } from "./request.js";

const query = (path, album) => `${path}?album=${encodeURIComponent(album)}`;

export const albums = async () => (await call("api/albums")).json();
export const files = async (album) => (await call(query("api/files", album))).json();

/**
 * The cover of a folder as a data address.
 */
export async function cover(album) {
  const blob = await (await call(query("api/cover", album))).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function upload(album, name, file) {
  return call(`api/music/${encodeURIComponent(album)}/${encodeURIComponent(name)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    body: file,
  });
}
