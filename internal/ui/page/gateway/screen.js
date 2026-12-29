import { send } from "./request.js";

const screen = (cmd, args) => send("screen", cmd, args);

export const setMode = (mode) => screen("screen.set_mode", { mode });
export const setPicture = (picture) => screen("screen.set_picture", picture);
export const select = (name) => screen("anim.select", { name });
export const remove = (name) => screen("anim.remove", { name });
export const thumbnail = async (name) => (await screen("anim.thumbnail", { name })).data;

/**
 * The file name without its ending, limited to what the screen service accepts.
 */
export function animationName(file) {
  const name = file.replace(/\.[^.]*$/, "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
  return name.replace(/^[-_]+/, "").slice(0, 64) || "animation";
}

function base64(bytes) {
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}

/**
 * Sends a file in the chunk size the screen service asks for.
 */
export async function upload(file, report) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const sha256 = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const begun = await screen("anim.upload_begin", { name: animationName(file.name), size: bytes.length, sha256 });
  for (let offset = 0; offset < bytes.length; offset += begun.chunk_size) {
    report(`Uploading, ${Math.floor((offset / bytes.length) * 100)} percent`);
    const data = base64(bytes.subarray(offset, offset + begun.chunk_size));
    await screen("anim.upload_chunk", { upload: begun.upload, offset, data });
  }
  await screen("anim.upload_end", { upload: begun.upload });
}
