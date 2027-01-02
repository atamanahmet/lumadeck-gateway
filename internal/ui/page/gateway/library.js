import { send } from "./request.js";

const player = (cmd, args) => send("player", cmd, args);

export const songs = (offset) => player("library.songs", { offset });
export const play = (paths) => player("library.play", { paths, index: 0 });
export const remove = (paths) => player("library.delete", { paths });
export const files = (folder, offset) => player("library.files", { folder, offset });
export const move = (paths, to) => player("library.move", { paths, to });
export const mkdir = (path) => player("library.mkdir", { path });
export const rename = (path, name) => player("library.rename", { path, name });
export const playlist = () => player("playlist.get");
export const addToPlaylist = (paths) => player("playlist.add", { paths });
export const removeFromPlaylist = (paths) => player("playlist.remove", { paths });
