import { send } from "./request.js";

const player = (cmd, args) => send("player", cmd, args);

export const search = (query, kind) => player("art.search", { query, kind });
export const preview = (release, id) => player("art.preview", { release, id });
export const download = (folder, kind, release, id) => player("art.download", { folder, kind, release, id });
