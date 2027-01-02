// Package web answers browsers.
package web

import (
	"io/fs"
	"net/http"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
	"github.com/atamanahmet/lumadeck-gateway/internal/units"
	"github.com/atamanahmet/lumadeck-gateway/internal/upstream"
)

const writeLimit = 10 * time.Second

// Devices pairs devices and knows their tokens and roles.
type Devices interface {
	Ask(name, previous string) (token, number string, err error)
	Find(token string) (pairing.Device, bool, error)
	Pending() (pairing.Request, bool, error)
	Accept(number string, role pairing.Role) error
	Reject(number string) error
	Devices() ([]pairing.Device, error)
	Unpair(name string) (int, error)
}

// Config is what the handlers work with.
type Config struct {
	Page    fs.FS
	Devices Devices
	// Known tells whether host is a name of this gateway.
	Known  func(host string) bool
	Player Commander
	Screen Commander
	Feed   *upstream.Feed
	Power  Power
	Music  Music
	Units  Units
	// Preferences may be nil, which leaves replies uncompressed.
	Preferences Preferences
	// Terminal is the Unix socket of the web terminal.
	Terminal string
	// Check gives the channel for the next login check of an open connection.
	Check func() <-chan time.Time
}

// Handler serves the page, joining, the API and the terminal behind guard. All
// paths under /api/ except joining need a login, and some need a role.
func Handler(config Config) http.Handler {
	devices := config.Devices
	api := http.NewServeMux()
	api.HandleFunc("POST /api/player", command("player", config.Player))
	api.HandleFunc("POST /api/screen", command("screen", config.Screen))
	api.HandleFunc("GET /api/events", limitStreams(stream(config.Feed, devices, config.Check)))
	api.HandleFunc("GET /api/session", func(w http.ResponseWriter, r *http.Request) {
		reply(w, session(deviceOf(r)))
	})
	api.HandleFunc("POST /api/system", requireRole(pairing.User, system(config.Power)))
	api.HandleFunc("GET /api/services", requireRole(pairing.User, services(config.Units)))
	for _, action := range []units.Action{units.Restart, units.Stop, units.Start} {
		api.HandleFunc("POST /api/services/{name}/"+action.String(), requireRole(pairing.User, control(config.Units, action)))
	}
	save := requireRole(pairing.User, upload(config.Music))
	api.HandleFunc("PUT /api/music/{name}", save)
	api.HandleFunc("PUT /api/music/{album}/{name}", save)
	api.HandleFunc("GET /api/albums", albums(config.Music))
	api.HandleFunc("GET /api/files", requireRole(pairing.User, files(config.Music)))
	api.HandleFunc("GET /api/cover", cover(config.Music))
	api.HandleFunc("GET /api/cover-file", requireRole(pairing.User, coverFile(config.Music)))
	api.HandleFunc("GET /api/storage", requireRole(pairing.User, storage(config.Music)))
	api.HandleFunc("GET /api/settings", showSettings(config.Preferences))
	api.HandleFunc("POST /api/settings", requireRole(pairing.Admin, changeSettings(config.Preferences)))
	api.HandleFunc("GET /api/admin/request", requireRole(pairing.Admin, waiting(devices)))
	api.HandleFunc("POST /api/admin/accept", requireRole(pairing.Admin, accept(devices)))
	api.HandleFunc("POST /api/admin/reject", requireRole(pairing.Admin, reject(devices)))
	api.HandleFunc("GET /api/admin/devices", requireRole(pairing.Admin, list(devices)))
	api.HandleFunc("POST /api/admin/remove", requireRole(pairing.Admin, remove(devices)))

	packed := func(next http.Handler) http.Handler {
		if config.Preferences == nil {
			return next
		}
		return compress(config.Preferences.Compression, next)
	}
	mux := http.NewServeMux()
	mux.Handle("GET /", packed(http.FileServerFS(config.Page)))
	mux.Handle("POST /api/join", packed(join(devices)))
	protected := packed(requireLogin(devices, api))
	mux.Handle("GET /api/", protected)
	mux.Handle("POST /api/", protected)
	mux.Handle("PUT /api/", protected)
	mux.Handle("GET /terminal/", requireLogin(devices,
		requireRole(pairing.Admin, terminal(config.Terminal, devices, config.Check))))
	return guard(config.Known, mux)
}
