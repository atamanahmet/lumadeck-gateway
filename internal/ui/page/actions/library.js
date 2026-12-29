import * as library from "../gateway/library.js";
import * as music from "../gateway/music.js";
import * as player from "../gateway/player.js";
import { coverName } from "../state/upload-plan.js";

/**
 * What the library view can do. A changed playlist is shown from the reply.
 */
export function libraryActions({ run, catalog }) {
  const playlist = (command) => run(async () => catalog.setPlaylist(await command()));
  return {
    onPlayPaths: (paths) => paths.length && run(() => library.play(paths)),
    onResume: () => run(() => player.play()),
    onPause: () => run(player.pause),
    onPrevious: () => run(player.previous),
    onNext: () => run(player.next),
    onStop: () => run(player.stop),
    onVolume: (level) => run(() => player.setVolume(level)),
    onShuffle: (enabled) => run(() => player.setShuffle(enabled)),
    onAdd: (paths) => playlist(() => library.addToPlaylist(paths)),
    onRemove: (path) => playlist(() => library.removeFromPlaylist([path])),
    onDelete: (path) => run(() => library.remove([path])),
    onCover: (folder, file) => run(async () => {
      await music.upload(folder, coverName(file), file);
      await catalog.loadFolders();
    }),
  };
}
