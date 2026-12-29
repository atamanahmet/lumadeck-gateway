const ranks = { guest: 0, user: 1, admin: 2 };
const needed = {
  eject: "user",
  pickRelease: "user",
  upload: "user",
  deck: "user",
  power: "user",
  addMusic: "user",
  addToPlaylist: "user",
  removeFromPlaylist: "admin",
  deleteMusic: "admin",
  changeCover: "admin",
  removeAnimation: "admin",
  requests: "admin",
  devices: "admin",
  terminal: "admin",
  picture: "admin",
  network: "admin",
};

export function allowed(role, feature) {
  return ranks[role] >= ranks[needed[feature] ?? "guest"];
}
