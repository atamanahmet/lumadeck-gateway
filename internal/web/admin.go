package web

import (
	"net/http"

	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
)

// waiting returns the name and number of the device that asks to join, or no
// content when none does.
func waiting(devices Devices) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		request, found, err := devices.Pending()
		switch {
		case err != nil:
			fail(w, "read request", err)
		case !found:
			w.WriteHeader(http.StatusNoContent)
		default:
			reply(w, map[string]string{"name": request.Name, "number": request.Number})
		}
	}
}

// accept pairs the waiting device with the role the admin picked.
func accept(devices Devices) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Number string `json:"number"`
			Role   string `json:"role"`
		}
		if !decode(w, r, &request) {
			return
		}
		role, err := pairing.ParseRole(request.Role)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		if err := devices.Accept(request.Number, role); err != nil {
			fail(w, "accept", err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}

// reject drops the waiting request.
func reject(devices Devices) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Number string `json:"number"`
		}
		if !decode(w, r, &request) {
			return
		}
		if err := devices.Reject(request.Number); err != nil {
			fail(w, "reject", err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}

// list returns the paired devices.
func list(devices Devices) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		paired, err := devices.Devices()
		if err != nil {
			fail(w, "list devices", err)
			return
		}
		entries := make([]map[string]string, 0, len(paired))
		for _, device := range paired {
			entries = append(entries, session(device))
		}
		reply(w, entries)
	}
}

// remove unpairs a device. An admin cannot remove itself, which keeps one in place.
func remove(devices Devices) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Name string `json:"name"`
		}
		if !decode(w, r, &request) {
			return
		}
		if request.Name == deviceOf(r).Name {
			http.Error(w, "you cannot remove your own device", http.StatusConflict)
			return
		}
		if _, err := devices.Unpair(request.Name); err != nil {
			fail(w, "remove", err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}

// session is what the page learns about a device.
func session(device pairing.Device) map[string]string {
	return map[string]string{"name": device.Name, "role": device.Role.String()}
}
