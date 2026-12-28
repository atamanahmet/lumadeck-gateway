package web

import (
	"errors"
	"log"
	"mime"
	"net"
	"net/http"
	"strings"
	"time"
)

const (
	requestLimit = 10 * time.Second
	maxStreams   = 4
)

// guard refuses requests that another site or a rebound name can send, and sets
// the time limits of a request. known tells whether host is a name of the gateway.
func guard(known func(host string) bool, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'")
		if err := setDeadlines(w, r); err != nil {
			log.Printf("time limit: %v", err)
			http.Error(w, "server error", http.StatusInternalServerError)
			return
		}
		host, _, err := net.SplitHostPort(r.Host)
		if err != nil {
			host = r.Host
		}
		if !known(host) {
			http.Error(w, "unknown host", http.StatusMisdirectedRequest)
			return
		}
		changes := r.Method != http.MethodGet && r.Method != http.MethodHead
		if origin := r.Header.Get("Origin"); (changes || origin != "") && !strings.EqualFold(origin, "https://"+r.Host) {
			http.Error(w, "wrong origin", http.StatusForbidden)
			return
		}
		if changes {
			wanted := "application/json"
			if r.Method == http.MethodPut {
				wanted = "application/octet-stream"
			}
			if kind, _, err := mime.ParseMediaType(r.Header.Get("Content-Type")); err != nil || kind != wanted {
				http.Error(w, "content type must be "+wanted, http.StatusUnsupportedMediaType)
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

// setDeadlines limits the time to write a reply, and to read a body.
// A read limit on other requests would cut the event stream.
func setDeadlines(w http.ResponseWriter, r *http.Request) error {
	control := http.NewResponseController(w)
	deadline := time.Now().Add(requestLimit)
	var err error
	if r.Method == http.MethodPost || r.Method == http.MethodPut {
		err = control.SetReadDeadline(deadline)
	}
	return errors.Join(err, control.SetWriteDeadline(deadline))
}

// limitStreams lets at most maxStreams requests run in next at once.
func limitStreams(next http.HandlerFunc) http.HandlerFunc {
	slots := make(chan struct{}, maxStreams)
	return func(w http.ResponseWriter, r *http.Request) {
		select {
		case slots <- struct{}{}:
			defer func() { <-slots }()
			next(w, r)
		default:
			http.Error(w, "too many event streams", http.StatusServiceUnavailable)
		}
	}
}
