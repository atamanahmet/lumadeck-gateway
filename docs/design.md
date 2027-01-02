# Lumadeck gateway, design

Status: written, not tested on a phone or a Pi.

## 1. Decided

- A third program in its own repo, `lumadeck-gateway`. The player and the screen do not depend on it.
- Home network only. No internet exposure, no cloud relay. Access from outside goes through a VPN, which is not part of this project.
- The phone client is a web page served by the gateway.

## 2. Shape

    phone browser  --HTTPS-->  gateway  --Unix socket-->  player
                                        --Unix socket-->  screen

- One Go binary, standard library only. The page is embedded in it.
- A systemd user service, run by the same user as the other two, because their sockets are owner only.
- Either service may be missing or down. The gateway keeps working for the other one.
- The player protocol and the screen protocol need no change.

## 3. HTTP interface

HTTP/2 over TLS puts all requests of a browser on one connection. Commands use POST, events use Server-Sent Events. No WebSocket, so no new module.

| Path | Login | Use |
|---|---|---|
| `GET /` and page files | no | the web page |
| `POST /api/join` | no | ask to join, returns the number to compare |
| `POST /api/player` | yes | one player request line, returns its reply line |
| `POST /api/screen` | yes | one screen request line, returns its reply line |
| `GET /api/events` | yes | events of both services |
| `GET /api/session` | yes | name and role of this device |
| `GET /api/services` | user | state and use of the player, mpv, screen and gateway units |
| `POST /api/services/{name}/restart` | user | restart one of these units, answers 202 |
| `POST /api/services/{name}/stop` | user | stop one of these units, answers 202, 400 for `gateway` |
| `POST /api/services/{name}/start` | user | start one of these units, answers 202 |
| `POST /api/system` | user | `standby`, `wake`, `restart` or `shutdown` |
| `PUT /api/music/{name}` | user | store a music file in the music folder, to be removed once the app stops calling it |
| `PUT /api/music/{album}/{name}` | user | store a file in an album folder, one small (up to 4 MB) and one big upload run at a time |
| `GET /api/albums` | yes | every folder with the version of its cover |
| `GET /api/files?album=` | user | name and size of the files of a folder |
| `GET /api/cover?album=` | yes | cover image of a folder |
| `GET /api/cover-file?album=&name=` | user | one jpg, jpeg or png of a folder |
| `GET /api/storage` | user | free and total bytes of the disk of the music folder |
| `GET /api/settings` | yes | gateway settings |
| `POST /api/settings` | admin | change gateway settings |
| `GET /api/admin/request` and `/devices` | admin | the waiting device, all devices |
| `POST /api/admin/accept`, `/reject`, `/remove` | admin | decide on a device, remove one |
| `/terminal/` | admin | web terminal |

- Request and reply bodies are the JSON envelope of the two protocols. A body is at most 256 KiB.
- The gateway checks that the body is one JSON object with `v`, `id` and `cmd`, and that the role allows `cmd`. It passes on only `v`, `id`, `cmd` and `args`. A refused command gets the code `not_allowed`.
- `subscribe` is refused with `unknown_command`. The gateway owns the subscriptions.
- A service that cannot be reached gives a normal failed reply with the code `unavailable`.

Events:

    event: player
    data: {"v":1,"event":"state","data":{}}

    event: screen
    data: {"v":1,"event":"screen","data":{}}

    event: link
    data: {"player":"up","screen":"down"}

Compression:

- Text replies and page files are sent with gzip when the browser takes it. Events, images, fonts and the terminal are not compressed.
- On by default. An admin turns it off with `{"compression":false}`. The choice is kept in `preferences.json` in the gateway folder.

Lyrics offset:

- `lyrics_offset_ms` is the default lyrics timing offset, a whole number from -3000 to 3000, kept in `preferences.json`. Without it the value is 0.
- The gateway only keeps it. Every role reads it, an admin changes it.

Upload types:

- `upload_types` is the list of file endings an upload takes, lowercase without the dot, kept in `preferences.json`. Without it the list is `flac`, `mp3`, `wav`, `ogg`, `opus`, `m4a`, `aac`.
- An admin sends the whole new list. Each entry is 1 to 10 of `a-z 0-9`, at most 32, repeated ones are removed. `m3u` and `m3u8` are refused. An empty list stops all audio uploads.
- The list only limits new uploads. Saved files stay listed.
- `lrc` lyrics files are always taken, whatever the list holds. They are at most 1 MB, else 413, and are saved with a lowercase `.lrc` ending. An upload with `?replace=true` replaces a saved one, the old file stays until the new one is complete. The player uses the one with the name of the song, and deletes, renames and moves it with the song. `GET /api/files` lists it.

## 4. Connections to the services

Each service gets at most two connections from the gateway.

- Commands: one shared connection, one request at a time. The gateway replaces the request `id` with its own and puts the old one back in the reply. A screen upload stays alive, because all its chunks use this connection. The `art.` commands and `lyrics.get` of the player use a second connection, because they can take long.
- Events: one subscribed connection, open only while at least one browser listens. The gateway keeps the newest line of each event name and sends those to a new browser.
- Reconnect waits grow from 1 s to 30 s.
- A command without a reply in 30 s fails, and that connection is closed.

## 5. TLS

A browser cannot check a certificate by a code, so the phone has to trust it once.

Proposed: on first run the gateway makes its own certificate authority, signs one server certificate with it, then throws the authority key away. The user installs the authority certificate on the phone. With the key gone, nobody can sign other sites with it.

- Names in the certificate: `<hostname>.local` and the LAN address.
- Lifetime: the server certificate lasts at most 825 days, the limit of Apple devices. After that the user installs a new one.
- Keys: ECDSA P-256. The private key file is mode 0600.
- The user copies the certificate to the phone from the Pi, over SSH. It is never offered over plain HTTP.

The other choice is a plain self-signed certificate and clicking through the browser warning. It is easier, but a device on the same Wi-Fi can pose as the gateway on first use, and users learn to ignore warnings. Not recommended.

Not tested: installing on iOS and Android, `.local` names on Android, Server-Sent Events with a private authority.

## 6. Joining and roles

1. A new device opens the page, gives a name and taps "Ask to join". It gets a cookie and a number of 4 digits.
2. An admin sees the name and number on the page, compares them and accepts as guest, user or admin. No code is typed.
3. The cookie works from that moment. It holds a random 32 byte token: `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Strict`.

The first admin is accepted on the Pi with `lumadeck-gateway accept <number> admin`, as nobody else can yet.

- One request waits at a time, for 2 minutes. Anyone on the Wi-Fi can ask, so compare the number.
- The gateway stores only hashes of the tokens, in files of mode 0600.
- A guest ends after 24 hours. A removed or ended device loses its event stream and terminal within 30 s.
- A role is changed by removing the device and accepting it again.

| May | Guest | User | Admin |
|---|---|---|---|
| Play, pause, stop, skip, volume, shuffle | yes | yes | yes |
| Screen mode, pick an animation | yes | yes | yes |
| Browse and play the library, see the playlist, get lyrics | yes | yes | yes |
| Eject, pick a release, upload animations and music | no | yes | yes |
| Add to the playlist, list the files of an album | no | yes | yes |
| Delete songs and folders, remove from the playlist, replace a cover | no | no | yes |
| Sleep, wake, restart, shut down | no | yes | yes |
| See, stop, start and restart the services | no | yes | yes |
| Remove animations | no | no | yes |
| Accept and remove devices, terminal | no | no | yes |

A command that is not in the list of the gateway needs an admin.

## 7. Protection

Everyone on the Wi-Fi counts as hostile until paired.

| Risk | Rule |
|---|---|
| Reached from the internet | refuse addresses that are not private, link local, or IPv6 in a /64 or smaller network of the gateway |
| Web page of another site sends commands | `SameSite=Strict`, check `Origin`, require `Content-Type: application/json`, no CORS headers |
| DNS rebinding | refuse a `Host` that is not a name of this gateway |
| Script in a track title | the page writes text with `textContent` only, `Content-Security-Policy: default-src 'self'`, plus `img-src data:` for the cover and `frame-ancestors 'none'` |
| Slow or many clients | time limits on headers, bodies and writes, at most 16 connections, 6 from one address, and 4 event streams |
| Secrets in logs | never log tokens or cookies |
| A user runs other things on the Pi | power actions and services are fixed names, one polkit rule allows only reboot and power off |
| Stolen admin login | the terminal asks for the Pi password again |

## 8. Limits on the Pi

- Target: under 20 MB of memory when idle. Not measured.
- No polling. With no browser connected, the gateway holds no event connection.
- Service use is read only when asked: one `systemctl --user show`, then `/proc`. The page computes the CPU percent from two replies.
- A service is `live` only while its process runs. Stopped, failed, starting or stopping it is `dropped`. `missing` means the unit is not installed.
- Stopping or restarting the player does the same to mpv, as mpv is `PartOf` it. Starting the player starts mpv, as the player `Wants` it. Stopping mpv leaves the player running.
- TLS handshake time on the Pi Zero is not measured.

## 9. First version

In: pairing, now playing with cover, play, pause, next, previous, volume, shuffle, eject, screen mode, animation list, select, upload and remove.

Out: access from outside the home, release selection, offline page, native app.

## Sleep, power and terminal

- The Pi Zero has no practical suspend. Sleep stops the music and turns the screen off, Linux stays on, and wake is instant. Wake sets the screen mode to automatic.
- Shut down halts the Pi. Only a button between GPIO3 and ground starts it again.
- An optional button on GPIO3 toggles sleep while the Pi runs (`button` in the config). Not wired yet.
- The terminal is `ttyd` on a Unix socket, run as its own user service. It runs `ssh localhost` with a password. The gateway only passes it through, and drops the cookie.

## Music library

- The player plays the FLAC files of its music folder. The gateway uploads into the same folder (`music` in the config) and serves what the player protocol does not: album folders, file lists and covers.
- An upload makes one folder level. Folders copied by hand can be deeper, they are listed and their covers are served.
- An album takes `jpg`, `jpeg`, `png`, `lrc` and the upload types, other files get 400. The music folder itself takes `lrc` and the upload types. Booklet pages and covers are pictures. Hidden names and `Saved.m3u`, the playlist of the player, are refused. No file is replaced, except a cover by an admin and lyrics with `?replace=true`.
- A cover is `cover.jpg`, else `cover.png`. Replacing one removes the other.
- No path leaves the music folder. Symbolic links inside it are not followed.

## 10. Open questions

1. Port. Proposed: 8443.
2. Should the number of a waiting device also show on the panel? It needs a new screen command. Proposed: not yet.
