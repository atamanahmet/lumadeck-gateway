const ranks = { guest: 0, user: 1, admin: 2 };
const needed = {
  eject: "user",
  pickRelease: "user",
  upload: "user",
  deck: "user",
  power: "user",
  status: "user",
  files: "admin",
  uploadTypes: "admin",
  addMusic: "user",
  addToPlaylist: "user",
  removeFromPlaylist: "admin",
  deleteMusic: "admin",
  renameFolder: "admin",
  findArt: "admin",
  changeCover: "admin",
  removeAnimation: "admin",
  requests: "admin",
  devices: "admin",
  terminal: "admin",
  picture: "admin",
  volumeRange: "admin",
  volumeMax: "admin",
  lyricsDefault: "admin",
  lyricsShift: "admin",
  seek: "guest",
  volume: "guest",
  network: "admin",
};

export function allowed(role, feature) {
  return ranks[role] >= ranks[needed[feature] ?? "guest"];
}
