# lumadeck-gateway

Phone access to [lumadeck-hifi](https://github.com/atamanahmet/lumadeck-hifi) and [lumadeck-screen](https://github.com/atamanahmet/lumadeck-screen) on the home network. See [the design](docs/design.md).

## Status

Certificate, joining with roles, protection, the API to the player and the screen, power buttons, music upload and library, web terminal, the page and the service files. Not tried with the real services, on a phone or on a Pi.

## On the Pi

Raspberry Pi OS with the player or the screen already set up, run as the same user, because their sockets are owner only.

Build on the PC in PowerShell, then copy the binary and the service file:

    $env:GOOS="linux"; $env:GOARCH="arm"; $env:GOARM="6"; $env:CGO_ENABLED="0"
    go build -ldflags "-s -w" -o bin/lumadeck-gateway ./cmd/lumadeck-gateway
    scp bin/lumadeck-gateway scripts/lumadeck-gateway.service user@host:~/

On the Pi, start it now and at every boot:

    chmod +x ~/lumadeck-gateway
    mkdir -p ~/.config/systemd/user
    cp ~/lumadeck-gateway.service ~/.config/systemd/user/
    systemctl --user daemon-reload
    systemctl --user enable --now lumadeck-gateway
    sudo loginctl enable-linger $USER

Without the last command the service starts only when you log in. Read the log with `journalctl --user -u lumadeck-gateway`. Without a network at the first start it waits and tries again.

To update, stop the service with `systemctl --user stop lumadeck-gateway`, copy the new binary and start it again.

Then set up the phone:

1. On the PC, copy the certificate from the Pi: `scp user@host:.local/share/lumadeck/gateway/ca.crt .`
2. Install it on the phone as in the certificate check below.
3. Open `https://<name>.local:8443`, give the phone a name and tap "Ask to join". On the Pi run `~/lumadeck-gateway accept <number> admin` with the number the phone shows.

### Restart and shut down buttons

Allow the gateway to do these two things and nothing else. Copy `scripts/50-lumadeck-power.rules` to the Pi, then:

    sudo cp 50-lumadeck-power.rules /etc/polkit-1/rules.d/
    sudo groupadd -f lumadeck-power
    sudo usermod -aG lumadeck-power $USER
    sudo reboot

### Terminal

Needs `ttyd` 1.7.4 or newer and the SSH server. Whether `ttyd` installs on a Pi Zero is not checked, try `apt-cache policy ttyd`.

    sudo apt install ttyd
    sudo systemctl enable --now ssh
    cp ~/lumadeck-terminal.service ~/.config/systemd/user/
    systemctl --user daemon-reload
    systemctl --user enable --now lumadeck-terminal

Copy `scripts/lumadeck-terminal.service` first. An admin opens the terminal from the Deck tab and types the Pi password. Whoever has an admin phone and that password has the whole Pi, with `sudo` if your user has it.

### Button, not wired yet

A push button between GPIO3 (pin 5) and ground (pin 6). It starts a shut down Pi without any setting. To also toggle sleep, add to `/boot/firmware/config.txt`:

    dtoverlay=gpio-key,gpio=3,keycode=148,label=deck

Add your user to the `input` group, find the device with `ls /dev/input/by-path`, set it as `button` in the settings and reboot. I2C must be off, it uses the same pin. Not tried on hardware.

### Measure

Not measured yet. The target is under 20 MB of memory when idle.

Memory in KB and CPU time, on the Pi:

    ps -o rss,cputime -p $(systemctl --user show -p MainPID --value lumadeck-gateway)

TLS handshake, from the PC in the folder with `ca.crt`. The handshake time is the second number minus the first, in seconds:

    curl.exe --ssl-no-revoke --cacert ca.crt -s -o NUL -w "%{time_connect} %{time_appconnect}\n" https://<name>.local:8443/

## Settings

Optional, in `~/.config/lumadeck/gateway.json`. Leave out what you do not change. An unknown key stops the program.

    {
      "port": 8443,
      "player": "/run/user/1000/lumadeck/player.sock",
      "screen": "/run/user/1000/lumadeck/screen.sock",
      "folder": "/home/user/.local/share/lumadeck/gateway",
      "hosts": ["music.home"],
      "music": "/home/user/Music",
      "terminal": "/run/user/1000/lumadeck/terminal.sock",
      "button": "/dev/input/by-path/platform-deck-event"
    }

`hosts` are extra names for the gateway, next to `<name>.local`. A new name needs a new certificate, see below. The `serve` flags `-port`, `-player` and `-screen` go over the file. After a change of `folder`, join the phones again. Leave `button` out until the button is wired.

## Certificate check

To try it without installing, run it on the Pi or a PC on the same Wi-Fi as the phone:

    go run ./cmd/lumadeck-gateway serve

It prints the certificate folder and the names the certificate covers. Allow the port in the firewall when asked, for private networks only.

1. Copy `ca.crt` from that folder to the phone. Never copy `server.key`.
2. iPhone: open the file, install the profile in Settings, then turn it on in Settings, General, About, Certificate Trust Settings.
3. Android: Settings, search for "CA certificate", install the file.
4. Open `https://<name>.local:8443`, then `https://<address>:8443`. There must be no warning. Join the phone, the page must then not show "Connecting", "Reconnecting" or "Cannot reach the gateway".

The menu paths are written from memory.

A new address or host name needs a new certificate: stop the program, delete `ca.crt`, `server.crt` and `server.key`, start it again, and install the new `ca.crt`. Remove the old one from the phone.

## Devices and roles

A new device taps "Ask to join". An admin compares the number and accepts it as guest, user or admin, see [the design](docs/design.md) for what each may do. A guest ends after 24 hours.

    lumadeck-gateway requests                   the waiting device
    lumadeck-gateway accept <number> <role>     accept it
    lumadeck-gateway devices                    list devices
    lumadeck-gateway unpair <name>              remove the device with that name

On the Pi the binary is `~/lumadeck-gateway`. The address by name and the address by number are two logins, join on the one you will use.

## API

All but joining need an accepted device, and some a role.

    POST /api/join           {"name":...}, returns the number to compare
    POST /api/player         one request line of the player protocol, returns its reply
    POST /api/screen         one request line of the screen protocol, returns its reply
    GET  /api/events         events named player, screen and link
    GET  /api/session        name and role
    GET  /api/services       state, up time, CPU time and memory of player, mpv, screen, gateway, user
    POST /api/services/<name>/restart   restart one of them, returns 202, user
    POST /api/services/<name>/stop      stop one of them, not the gateway, returns 202, user
    POST /api/services/<name>/start     start one of them, returns 202, user
    POST /api/system         {"action":"standby"}, or wake, restart, shutdown
    PUT  /api/music/<name>   the file as body, application/octet-stream, up to 1 GB
    PUT  /api/music/<album>/<name>   the same, into an album folder
    GET  /api/albums         [{"folder":...,"cover":version or null}]
    GET  /api/files?album=<folder>   [{"name":...,"size":...}], user
    GET  /api/cover?album=<folder>   cover.jpg or cover.png, else 404
    GET  /api/cover-file?album=<folder>&name=<file>   a jpg, jpeg or png of the folder, user
    GET  /api/storage        {"free":bytes,"total":bytes} of the music disk, user
    GET  /api/settings       {"compression":true,"upload_types":["flac",...],"lyrics_offset_ms":0}
    POST /api/settings       any of these fields, admin

Music goes to `~/Music` and keeps 500 MB of the disk free. The player plays the FLAC files of that folder, set the same music folder for both. A folder is an album, its cover is `cover.jpg` or `cover.png` inside it. Only an admin replaces a cover. An upload takes the upload types and `.lrc` lyrics of up to 1 MB (replaced with `?replace=true`), an album also takes `jpg`, `jpeg` and `png`. The upload types are `flac`, `mp3`, `wav`, `ogg`, `opus`, `m4a` and `aac` until an admin changes them.

`serve` looks for `player.sock` and `screen.sock` in `$XDG_RUNTIME_DIR/lumadeck`. Use `-player` and `-screen` for other paths.

## Protection

The gateway answers only addresses of the local network, at most 16 connections, 6 from one address, and 4 event streams at once. The address in the browser must be one the certificate covers.

## Tests

    go test ./...
