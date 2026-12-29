/**
 * Keeps the songs, the folders and the playlist of the deck. The version goes up
 * with every change.
 */
export function createCatalog(api, onChange) {
  let data = { songs: null, folders: null, playlist: [], version: 0 };
  let songsRevision = null;
  let heard = { revision: null, playlist: null };
  let stale = false;
  let loading = null;

  function keep(changes) {
    data = { ...data, ...changes, version: data.version + 1 };
    onChange();
  }

  /**
   * Asks page by page, and starts over when the library changed in between.
   */
  async function fetchSongs() {
    for (;;) {
      const first = await api.songs(0);
      const songs = [...first.songs];
      let page = first;
      while (songs.length < first.total && page.songs.length && page.revision === first.revision) {
        page = await api.songs(songs.length);
        songs.push(...page.songs);
      }
      if (page.revision === first.revision) {
        songsRevision = first.revision;
        return songs;
      }
    }
  }

  async function drain() {
    try {
      while (stale) {
        stale = false;
        keep({ songs: await fetchSongs(), folders: await api.albums() });
      }
    } finally {
      loading = null;
    }
  }

  function loadSongs() {
    stale = true;
    loading ??= drain();
    return loading;
  }

  const loadPlaylist = async () => keep({ playlist: (await api.playlist()).paths });
  const loadFolders = async () => keep({ folders: await api.albums() });
  const reload = () => Promise.all([loadSongs(), loadPlaylist()]);

  async function apply({ revision, playlist_revision, played }) {
    if (played && data.songs) {
      keep({ songs: data.songs.map((song) => (song.path === played.path ? { ...song, plays: played.plays } : song)) });
    }
    const work = [];
    if (revision !== heard.revision && revision !== songsRevision) {
      work.push(loadSongs());
    }
    if (playlist_revision !== heard.playlist) {
      work.push(loadPlaylist());
    }
    heard = { revision, playlist: playlist_revision };
    await Promise.all(work);
  }

  function setPlaylist({ paths }) {
    keep({ playlist: paths });
  }

  return { reload, apply, loadFolders, setPlaylist, data: () => data };
}
