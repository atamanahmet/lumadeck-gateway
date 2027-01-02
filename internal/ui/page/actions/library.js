import * as library from "../gateway/library.js";
import * as player from "../gateway/player.js";

/**
 * What the library view can do. A changed playlist is shown from the reply.
 */
export function libraryActions({ run, catalog, onTitle }) {
  const playlist = (command) => run(async () => catalog.setPlaylist(await command()));
  return {
    onPlayPaths: (paths) => paths.length && run(() => library.play(paths)),
    onResume: () => run(() => player.play()),
    onPause: () => run(player.pause),
    onPrevious: () => run(player.previous),
    onNext: () => run(player.next),
    onStop: () => run(player.stop),
    onShuffle: (enabled) => run(() => player.setShuffle(enabled)),
    onAdd: (paths) => playlist(() => library.addToPlaylist(paths)),
    onRemove: (path) => playlist(() => library.removeFromPlaylist([path])),
    onTitle,
    onDelete: (path) => run(() => library.remove([path])),
    onRename: (path, name) => run(async () => {
      await library.rename(path, name);
      onTitle(path.slice(0, path.lastIndexOf("/") + 1) + name, "folder");
      await catalog.loadFolders();
    }),
  };
}
