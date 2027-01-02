import { call, post } from "./request.js";

export const settings = async () => (await call("api/settings")).json();
export const setCompression = (compression) => post("api/settings", { compression });
export const setLyricsOffset = (lyrics_offset_ms) => post("api/settings", { lyrics_offset_ms });
export const setUploadTypes = (upload_types) => post("api/settings", { upload_types });
