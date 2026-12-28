package web

import (
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"net/http/httputil"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
)

// terminalPolicy lets the page of the terminal program run its inline code.
const terminalPolicy = "default-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' data: blob:; frame-ancestors 'none'"

// terminal passes requests to the web terminal on a Unix socket. A connection
// ends when the device is no longer an admin, which check tests.
func terminal(socket string, devices finder, check func() <-chan time.Time) http.HandlerFunc {
	proxy := &httputil.ReverseProxy{
		Rewrite: func(request *httputil.ProxyRequest) {
			request.Out.URL.Scheme = "http"
			request.Out.URL.Host = "terminal"
			request.Out.Host = request.In.Host
			request.Out.Header.Del("Cookie")
		},
		Transport: &http.Transport{
			DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
				return (&net.Dialer{}).DialContext(ctx, "unix", socket)
			},
		},
		ErrorHandler: func(w http.ResponseWriter, _ *http.Request, err error) {
			log.Printf("terminal: %v", err)
			http.Error(w, "the terminal is not running", http.StatusBadGateway)
		},
	}
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Upgrade") != "" && r.Header.Get("Origin") == "" {
			http.Error(w, "wrong origin", http.StatusForbidden)
			return
		}
		control := http.NewResponseController(w)
		if err := errors.Join(control.SetReadDeadline(time.Time{}), control.SetWriteDeadline(time.Time{})); err != nil {
			log.Printf("terminal: clear time limit: %v", err)
			http.Error(w, "server error", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Security-Policy", terminalPolicy)
		ctx, cancel := context.WithCancel(r.Context())
		defer cancel()
		go watchAdmin(ctx, cancel, r, devices, check)
		proxy.ServeHTTP(w, r.WithContext(ctx))
	}
}

// watchAdmin calls cancel once the device of r is no longer an admin.
func watchAdmin(ctx context.Context, cancel context.CancelFunc, r *http.Request, devices finder, check func() <-chan time.Time) {
	for {
		select {
		case <-ctx.Done():
			return
		case <-check():
			if device, ok := loggedIn(r, devices); !ok || device.Role < pairing.Admin {
				cancel()
				return
			}
		}
	}
}
