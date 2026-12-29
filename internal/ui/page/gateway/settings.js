import { call, post } from "./request.js";

export const settings = async () => (await call("api/settings")).json();
export const setCompression = (compression) => post("api/settings", { compression });
