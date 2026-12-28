package web

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
)

const (
	cookieAge = 400 * 24 * time.Hour
	bodyLimit = 1024
)

// join asks to pair a device. It sets the cookie, which works once an admin
// accepts, and returns the number the admin must see. The cookie lasts 400 days,
// the longest a browser keeps one.
func join(devices Devices) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Name string `json:"name"`
		}
		if !decode(w, r, &request) {
			return
		}
		previous := ""
		if cookie, err := r.Cookie(cookieName); err == nil {
			previous = cookie.Value
		}
		token, number, err := devices.Ask(request.Name, previous)
		if err != nil {
			fail(w, "join", err)
			return
		}
		http.SetCookie(w, &http.Cookie{
			Name:     cookieName,
			Value:    token,
			Path:     "/",
			MaxAge:   int(cookieAge.Seconds()),
			Secure:   true,
			HttpOnly: true,
			SameSite: http.SameSiteStrictMode,
		})
		reply(w, map[string]string{"number": number})
	}
}

// decode reads a small JSON body into value, and answers the browser when it cannot.
func decode(w http.ResponseWriter, r *http.Request, value any) bool {
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, bodyLimit))
	if err := decoder.Decode(value); err != nil || decoder.Decode(&struct{}{}) != io.EOF {
		http.Error(w, "bad request", http.StatusBadRequest)
		return false
	}
	return true
}

// reply sends value as JSON.
func reply(w http.ResponseWriter, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if err := json.NewEncoder(w).Encode(value); err != nil {
		log.Printf("send reply: %v", err)
	}
}

// fail answers with the status of a pairing error. Other errors are only logged.
func fail(w http.ResponseWriter, action string, err error) {
	for known, status := range map[error]int{
		pairing.ErrName:      http.StatusBadRequest,
		pairing.ErrTaken:     http.StatusConflict,
		pairing.ErrBusy:      http.StatusTooManyRequests,
		pairing.ErrNoRequest: http.StatusNotFound,
	} {
		if errors.Is(err, known) {
			http.Error(w, known.Error(), status)
			return
		}
	}
	log.Printf("%s: %v", action, err)
	http.Error(w, action+" failed", http.StatusInternalServerError)
}
