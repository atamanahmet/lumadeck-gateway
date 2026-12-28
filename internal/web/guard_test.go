package web

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// anyHost accepts every host name.
func anyHost(string) bool { return true }

func TestGuard_RefusesForeignRequests(t *testing.T) {
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {})
	server := httptest.NewTLSServer(guard(func(host string) bool { return host == "127.0.0.1" }, next))
	defer server.Close()

	const json = "application/json"
	for _, test := range []struct {
		name, method, host, origin, kind string
		status                           int
	}{
		{name: "page", method: "GET", status: http.StatusOK},
		{name: "rebound name", method: "GET", host: "evil.example", status: http.StatusMisdirectedRequest},
		{name: "other site", method: "GET", origin: "https://evil.example", status: http.StatusForbidden},
		{name: "command", method: "POST", origin: server.URL, kind: json, status: http.StatusOK},
		{name: "no origin", method: "POST", kind: json, status: http.StatusForbidden},
		{name: "form post", method: "POST", origin: server.URL, kind: "text/plain", status: http.StatusUnsupportedMediaType},
	} {
		request, err := http.NewRequest(test.method, server.URL, nil)
		if err != nil {
			t.Fatal(err)
		}
		request.Host = test.host
		request.Header.Set("Origin", test.origin)
		request.Header.Set("Content-Type", test.kind)
		response, err := server.Client().Do(request)
		if err != nil {
			t.Fatal(err)
		}
		response.Body.Close()
		if response.StatusCode != test.status {
			t.Errorf("%s = %d, want %d", test.name, response.StatusCode, test.status)
		}
	}
}
