package web

import (
	"context"
	"log"
	"net/http"

	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
)

const cookieName = "__Host-lumadeck"

// commandRole is the lowest role that may send each command. A command that is
// not listed needs an admin.
var commandRole = map[string]pairing.Role{
	"hello":             pairing.Guest,
	"player.state":      pairing.Guest,
	"player.play":       pairing.Guest,
	"player.pause":      pairing.Guest,
	"player.stop":       pairing.Guest,
	"player.next":       pairing.Guest,
	"player.prev":       pairing.Guest,
	"player.volume":     pairing.Guest,
	"player.shuffle":    pairing.Guest,
	"player.seek":       pairing.Guest,
	"disc.get":          pairing.Guest,
	"disc.cover":        pairing.Guest,
	"library.songs":     pairing.Guest,
	"library.play":      pairing.Guest,
	"lyrics.get":        pairing.Guest,
	"playlist.get":      pairing.Guest,
	"screen.state":      pairing.Guest,
	"screen.set_mode":   pairing.Guest,
	"anim.list":         pairing.Guest,
	"anim.select":       pairing.Guest,
	"anim.thumbnail":    pairing.Guest,
	"drive.eject":       pairing.User,
	"disc.select":       pairing.User,
	"playlist.add":      pairing.User,
	"anim.upload_begin": pairing.User,
	"anim.upload_chunk": pairing.User,
	"anim.upload_end":   pairing.User,
}

// may tells whether role may send cmd.
func may(role pairing.Role, cmd string) bool {
	needed, listed := commandRole[cmd]
	if !listed {
		needed = pairing.Admin
	}
	return role >= needed
}

type deviceKey struct{}

// finder knows the device of a token.
type finder interface {
	Find(token string) (pairing.Device, bool, error)
}

// requireLogin passes on only requests with the cookie of a paired device.
func requireLogin(devices Devices, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		device, ok := loggedIn(r, devices)
		if !ok {
			http.Error(w, "not paired", http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), deviceKey{}, device)))
	})
}

// requireRole passes on only requests of a device with role or higher. It runs
// behind requireLogin.
func requireRole(role pairing.Role, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if deviceOf(r).Role < role {
			http.Error(w, "not allowed", http.StatusForbidden)
			return
		}
		next(w, r)
	}
}

// deviceOf returns the device that requireLogin found.
func deviceOf(r *http.Request) pairing.Device {
	device, _ := r.Context().Value(deviceKey{}).(pairing.Device)
	return device
}

// loggedIn returns the paired device whose cookie r has.
func loggedIn(r *http.Request, devices finder) (pairing.Device, bool) {
	cookie, err := r.Cookie(cookieName)
	if err != nil {
		return pairing.Device{}, false
	}
	device, found, err := devices.Find(cookie.Value)
	if err != nil {
		log.Printf("login: %v", err)
		return pairing.Device{}, false
	}
	return device, found
}
