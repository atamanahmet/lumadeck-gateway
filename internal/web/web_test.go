package web

import (
	"encoding/json"
	"io/fs"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
	"github.com/atamanahmet/lumadeck-gateway/internal/ui"
)

func TestHandler_ServesThePageAndItsScripts(t *testing.T) {
	server := httptest.NewTLSServer(Handler(Config{Page: ui.Files, Known: anyHost}))
	defer server.Close()
	for path, kind := range map[string]string{"/": "text/html", "/app.js": "javascript", "/base.css": "text/css", "/manifest.json": "application/json"} {
		response, err := server.Client().Get(server.URL + path)
		if err != nil {
			t.Fatal(err)
		}
		response.Body.Close()
		got := response.Header.Get("Content-Type")
		if response.StatusCode != http.StatusOK || !strings.Contains(got, kind) {
			t.Errorf("GET %s = %d %q, want %q", path, response.StatusCode, got, kind)
		}
	}
}

func TestHandler_ServesEveryPageFileWithoutLogin(t *testing.T) {
	server := httptest.NewTLSServer(Handler(Config{Page: ui.Files, Known: anyHost}))
	defer server.Close()
	err := fs.WalkDir(ui.Files, ".", func(path string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		response, err := server.Client().Get(server.URL + "/" + path)
		if err != nil {
			return err
		}
		response.Body.Close()
		if response.StatusCode != http.StatusOK {
			t.Errorf("GET %s = %d", path, response.StatusCode)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

// browser returns a function that sends requests to server the way the page does,
// with its own cookies.
func browser(t *testing.T, server *httptest.Server) func(method, path, body string) (int, string) {
	t.Helper()
	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatal(err)
	}
	client := &http.Client{Transport: server.Client().Transport, Jar: jar, Timeout: 5 * time.Second}
	return func(method, path, body string) (int, string) {
		t.Helper()
		request, err := http.NewRequest(method, server.URL+path, strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		request.Header.Set("Origin", server.URL)
		request.Header.Set("Content-Type", "application/json")
		if method == http.MethodPut {
			request.Header.Set("Content-Type", "application/octet-stream")
		}
		response, err := client.Do(request)
		if err != nil {
			t.Fatal(err)
		}
		defer response.Body.Close()
		var raw json.RawMessage
		if strings.HasPrefix(response.Header.Get("Content-Type"), "application/json") {
			if err := json.NewDecoder(response.Body).Decode(&raw); err != nil {
				t.Fatal(err)
			}
		}
		return response.StatusCode, string(raw)
	}
}

func TestHandler_AnAdminAcceptsAGuestAndRolesHold(t *testing.T) {
	store := pairing.New(t.TempDir(), time.Now)
	server := httptest.NewTLSServer(Handler(Config{Page: ui.Files, Devices: store, Known: anyHost, Player: downService{}}))
	defer server.Close()
	owner, visitor := browser(t, server), browser(t, server)
	want := func(do func(string, string, string) (int, string), method, path, body string, status int, contains string) string {
		t.Helper()
		got, text := do(method, path, body)
		if got != status || !strings.Contains(text, contains) {
			t.Errorf("%s %s %s = %d %s, want %d %s", method, path, body, got, text, status, contains)
		}
		return text
	}
	number := func(text string) string {
		var reply struct{ Number string }
		if err := json.Unmarshal([]byte(text), &reply); err != nil {
			t.Fatal(err)
		}
		return reply.Number
	}

	want(owner, "GET", "/api/session", "", http.StatusUnauthorized, "")
	first := number(want(owner, "POST", "/api/join", `{"name":"owner"}`, http.StatusOK, "number"))
	want(visitor, "POST", "/api/join", `{"name":"visitor"}`, http.StatusTooManyRequests, "")
	want(owner, "GET", "/api/session", "", http.StatusUnauthorized, "")
	if err := store.Accept(first, pairing.Admin); err != nil {
		t.Fatal(err)
	}
	want(owner, "GET", "/api/session", "", http.StatusOK, `"admin"`)

	second := number(want(visitor, "POST", "/api/join", `{"name":"visitor"}`, http.StatusOK, "number"))
	want(owner, "GET", "/api/admin/request", "", http.StatusOK, second)
	want(owner, "POST", "/api/admin/accept", `{"number":"`+second+`","role":"root"}`, http.StatusBadRequest, "")
	want(owner, "POST", "/api/admin/accept", `{"number":"`+second+`","role":"guest"}`, http.StatusNoContent, "")

	want(visitor, "GET", "/api/session", "", http.StatusOK, `"guest"`)
	want(visitor, "POST", "/api/player", `{"v":1,"id":"1","cmd":"player.play"}`, http.StatusOK, "unavailable")
	want(visitor, "POST", "/api/player", `{"v":1,"id":"1","cmd":"anim.thumbnail"}`, http.StatusOK, "unavailable")
	for _, cmd := range []string{"drive.eject", "anim.upload_begin", "anim.remove", "playlist.add", "library.delete", "playlist.remove", "made.up"} {
		want(visitor, "POST", "/api/player", `{"v":1,"id":"1","cmd":"`+cmd+`"}`, http.StatusOK, "not_allowed")
	}
	want(visitor, "POST", "/api/system", `{"action":"shutdown"}`, http.StatusForbidden, "")
	want(visitor, "PUT", "/api/music/a.mp3", "x", http.StatusForbidden, "")
	want(visitor, "GET", "/api/files?album=a", "", http.StatusForbidden, "")
	want(visitor, "PUT", "/api/music/a/b.flac", "x", http.StatusForbidden, "")
	want(visitor, "POST", "/api/settings", `{"compression":false}`, http.StatusForbidden, "")
	want(visitor, "GET", "/api/admin/devices", "", http.StatusForbidden, "")
	want(visitor, "GET", "/terminal/", "", http.StatusForbidden, "")

	want(owner, "POST", "/api/admin/remove", `{"name":"owner"}`, http.StatusConflict, "")
	want(owner, "POST", "/api/admin/remove", `{"name":"visitor"}`, http.StatusNoContent, "")
	want(visitor, "GET", "/api/session", "", http.StatusUnauthorized, "")
}
