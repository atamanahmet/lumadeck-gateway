import { send } from "./request.js";

const player = (cmd, args) => send("player", cmd, args);

export const play = (track) => player("player.play", track ? { track } : undefined);
export const pause = () => player("player.pause");
export const stop = () => player("player.stop");
export const seek = (position_ms) => player("player.seek", { position_ms });
export const previous = () => player("player.prev");
export const next = () => player("player.next");
export const setVolume = (level) => player("player.volume", { level });
export const setShuffle = (enabled) => player("player.shuffle", { enabled });
export const eject = () => player("drive.eject");
export const selectRelease = (release) => player("disc.select", { release });
export const cover = () => player("disc.cover");
