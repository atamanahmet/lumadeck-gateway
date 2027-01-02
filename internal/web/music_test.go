package web

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/music"
	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
	"github.com/atamanahmet/lumadeck-gateway/internal/preferences"
	"github.com/atamanahmet/lumadeck-gateway/internal/ui"
)

func TestCover_IsSentAndNotAgainWhileUnchanged(t *testing.T) {
	store := newMusic(t.TempDir())
	if err := store.AddToAlbum("a", "cover.png", 3, strings.NewReader("png"), music.Replace{}); err != nil {
		t.Fatal(err)
	}
	handler := cover(store)
	first := httptest.NewRecorder()
	handler(&deadlineRecorder{first}, httptest.NewRequest(http.MethodGet, "/api/cover?album=a", nil))
	if first.Code != http.StatusOK || first.Body.String() != "png" || first.Header().Get("Content-Type") != "image/png" {
		t.Fatalf("cover = %d %q %q", first.Code, first.Body, first.Header().Get("Content-Type"))
	}
	again := httptest.NewRequest(http.MethodGet, "/api/cover?album=a", nil)
	again.Header.Set("If-None-Match", first.Header().Get("ETag"))
	second := httptest.NewRecorder()
	handler(&deadlineRecorder{second}, again)
	if second.Code != http.StatusNotModified {
		t.Errorf("second cover = %d, want 304", second.Code)
	}
}

func TestCompress_PacksTextOnlyWhileOn(t *testing.T) {
	choices, err := preferences.Load(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	get := func(kind string) *httptest.ResponseRecorder {
		handler := compress(choices.Compression, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", kind)
			io.WriteString(w, "hello")
		}))
		request := httptest.NewRequest(http.MethodGet, "/", nil)
		request.Header.Set("Accept-Encoding", "gzip, br")
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		return recorder
	}
	packed := get("application/json")
	reader, err := gzip.NewReader(packed.Body)
	if err != nil {
		t.Fatal(err)
	}
	if text, err := io.ReadAll(reader); err != nil || string(text) != "hello" {
		t.Errorf("unpacked %q, %v, want hello", text, err)
	}
	for _, kind := range []string{"image/png", "font/woff2", "text/event-stream"} {
		if got := get(kind).Header().Get("Content-Encoding"); got != "" {
			t.Errorf("%s encoding = %q, want none", kind, got)
		}
	}
	off := false
	if err := choices.Update(preferences.Change{Compression: &off}); err != nil {
		t.Fatal(err)
	}
	if got := get("application/json").Header().Get("Content-Encoding"); got != "" {
		t.Errorf("encoding while off = %q, want none", got)
	}
}

func TestStorage_IsSentToAUserAndNotToAGuest(t *testing.T) {
	devices := pairing.New(t.TempDir(), time.Now)
	store := newMusic(filepath.Join(t.TempDir(), "music"))
	server := httptest.NewTLSServer(Handler(Config{Page: ui.Files, Devices: devices, Known: anyHost, Music: store}))
	defer server.Close()
	for _, role := range []pairing.Role{pairing.User, pairing.Guest} {
		status, text := paired(t, server, devices, role)("GET", "/api/storage", "")
		switch {
		case role == pairing.Guest:
			if status != http.StatusForbidden {
				t.Errorf("guest = %d, want 403", status)
			}
		case status != http.StatusOK || !strings.Contains(text, `"free":`) || !strings.Contains(text, `"total":`):
			t.Errorf("user = %d %s, want free and total", status, text)
		}
	}
}

func TestCoverFile_IsSentToAUserAndNotToAGuest(t *testing.T) {
	devices := pairing.New(t.TempDir(), time.Now)
	folder := t.TempDir()
	store := newMusic(folder)
	if err := store.AddToAlbum("a", "art-2.jpg", 3, strings.NewReader("jpg"), music.Replace{}); err != nil {
		t.Fatal(err)
	}
	server := httptest.NewTLSServer(Handler(Config{Page: ui.Files, Devices: devices, Known: anyHost, Music: store}))
	defer server.Close()
	user := paired(t, server, devices, pairing.User)
	guest := paired(t, server, devices, pairing.Guest)
	want := func(do func(string, string, string) (int, string), query string, status int) {
		t.Helper()
		if got, _ := do("GET", "/api/cover-file?"+query, ""); got != status {
			t.Errorf("GET %s = %d, want %d", query, got, status)
		}
	}
	want(user, "album=a&name=art-2.jpg", http.StatusOK)
	want(guest, "album=a&name=art-2.jpg", http.StatusForbidden)
	for _, query := range []string{"album=a&name=gone.jpg", "album=gone&name=art-2.jpg", "album=a&name=..%2Fa%2Fart-2.jpg",
		"album=a&name=.hidden.jpg", "album=a&name=a.flac"} {
		want(user, query, http.StatusNotFound)
	}
	if err := os.Symlink("art-2.jpg", filepath.Join(folder, "a", "link.jpg")); err != nil {
		t.Skipf("no symlinks here: %v", err)
	}
	want(user, "album=a&name=link.jpg", http.StatusNotFound)
}

// heldMusic keeps the upload named "held" running until release is closed.
type heldMusic struct {
	Music
	started, release chan struct{}
}

// Add waits for release when name is "held".
func (h heldMusic) Add(name string, _ int64, _ io.Reader, _ music.Replace) error {
	if name == "held" {
		h.started <- struct{}{}
		<-h.release
	}
	return nil
}

func TestUpload_OneSmallRunsBesideOneBig(t *testing.T) {
	for _, held := range []int64{smallUpload + 1, -1, smallUpload} {
		store := heldMusic{started: make(chan struct{}), release: make(chan struct{})}
		handler := upload(store)
		send := func(name string, size int64) int {
			request := httptest.NewRequest(http.MethodPut, "/api/music/"+name, nil)
			request.SetPathValue("name", name)
			request.ContentLength = size
			recorder := httptest.NewRecorder()
			handler(&deadlineRecorder{recorder}, request)
			return recorder.Code
		}
		done := make(chan int)
		go func() { done <- send("held", held) }()
		<-store.started
		same, other := int64(smallUpload+1), int64(smallUpload)
		if held == smallUpload {
			same, other = other, same
		}
		if got := send("next", same); got != http.StatusServiceUnavailable {
			t.Errorf("second upload of size %d beside %d = %d, want 503", same, held, got)
		}
		if got := send("next", other); got != http.StatusNoContent {
			t.Errorf("upload of size %d beside %d = %d, want 204", other, held, got)
		}
		close(store.release)
		if got := <-done; got != http.StatusNoContent {
			t.Errorf("held upload = %d, want 204", got)
		}
	}
}

// newMusic returns a store in folder that takes flac files.
func newMusic(folder string) *music.Store {
	return music.New(folder, func() []string { return []string{"flac"} })
}

func TestSettings_AnAdminChangesTheUploadTypes(t *testing.T) {
	devices := pairing.New(t.TempDir(), time.Now)
	choices, err := preferences.Load(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	store := music.New(t.TempDir(), choices.UploadTypes)
	server := httptest.NewTLSServer(Handler(Config{Page: ui.Files, Devices: devices, Known: anyHost, Music: store, Preferences: choices}))
	defer server.Close()
	admin := paired(t, server, devices, pairing.Admin)
	user := paired(t, server, devices, pairing.User)
	guest := paired(t, server, devices, pairing.Guest)
	want := func(do func(string, string, string) (int, string), method, path, body string, status int, contains string) {
		t.Helper()
		if got, text := do(method, path, body); got != status || !strings.Contains(text, contains) {
			t.Errorf("%s %s %s = %d %s, want %d %s", method, path, body, got, text, status, contains)
		}
	}
	defaults := `"upload_types":["flac","mp3","wav","ogg","opus","m4a","aac"]`
	want(guest, "GET", "/api/settings", "", http.StatusOK, defaults)
	want(user, "POST", "/api/settings", `{"upload_types":["ape"]}`, http.StatusForbidden, "")
	want(user, "PUT", "/api/music/a/one.ape", "x", http.StatusBadRequest, "")
	want(admin, "POST", "/api/settings", `{}`, http.StatusBadRequest, "")
	want(admin, "POST", "/api/settings", `{"compression":false,"upload_types":["m3u"]}`, http.StatusBadRequest, "")
	want(guest, "GET", "/api/settings", "", http.StatusOK, `"compression":true,`+defaults)
	want(admin, "POST", "/api/settings", `{"upload_types":["ape"]}`, http.StatusNoContent, "")
	want(admin, "POST", "/api/settings", `{"compression":false}`, http.StatusNoContent, "")
	want(user, "GET", "/api/settings", "", http.StatusOK, `{"compression":false,"upload_types":["ape"],"lyrics_offset_ms":0}`)
	want(user, "PUT", "/api/music/a/one.ape", "x", http.StatusNoContent, "")
	want(user, "PUT", "/api/music/a/two.flac", "x", http.StatusBadRequest, "")
	want(admin, "POST", "/api/settings", `{"upload_types":[]}`, http.StatusNoContent, "")
	want(user, "PUT", "/api/music/a/three.ape", "x", http.StatusBadRequest, "")
	want(user, "GET", "/api/files?album=a", "", http.StatusOK, "one.ape")
	want(user, "PUT", "/api/music/a/one.LRC", "x", http.StatusNoContent, "")
	want(user, "PUT", "/api/music/one.lrc", "x", http.StatusNoContent, "")
	want(user, "PUT", "/api/music/a/big.lrc", strings.Repeat("x", 1<<20+1), http.StatusRequestEntityTooLarge, "")
	want(guest, "PUT", "/api/music/a/two.lrc", "x", http.StatusForbidden, "")
	want(user, "PUT", "/api/music/a/one.lrc", "y", http.StatusConflict, "")
	want(guest, "PUT", "/api/music/a/one.lrc?replace=true", "y", http.StatusForbidden, "")
	want(user, "PUT", "/api/music/a/one.lrc?replace=true", "y", http.StatusNoContent, "")
	want(user, "PUT", "/api/music/one.lrc?replace=true", "y", http.StatusNoContent, "")
	want(user, "PUT", "/api/music/a/page.jpg", "x", http.StatusNoContent, "")
	want(user, "PUT", "/api/music/a/page.jpg?replace=true", "y", http.StatusConflict, "")
}

func TestSettings_AnAdminChangesTheLyricsOffset(t *testing.T) {
	devices := pairing.New(t.TempDir(), time.Now)
	folder := t.TempDir()
	choices, err := preferences.Load(folder)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewTLSServer(Handler(Config{Page: ui.Files, Devices: devices, Known: anyHost, Preferences: choices}))
	defer server.Close()
	admin := paired(t, server, devices, pairing.Admin)
	user := paired(t, server, devices, pairing.User)
	guest := paired(t, server, devices, pairing.Guest)
	want := func(do func(string, string, string) (int, string), method, body string, status int, contains string) {
		t.Helper()
		if got, text := do(method, "/api/settings", body); got != status || !strings.Contains(text, contains) {
			t.Errorf("%s /api/settings %s = %d %s, want %d %s", method, body, got, text, status, contains)
		}
	}
	want(guest, "GET", "", http.StatusOK, `"lyrics_offset_ms":0`)
	want(user, "POST", `{"lyrics_offset_ms":100}`, http.StatusForbidden, "")
	want(guest, "POST", `{"lyrics_offset_ms":100}`, http.StatusForbidden, "")
	for _, body := range []string{`{"lyrics_offset_ms":-3001}`, `{"lyrics_offset_ms":3001}`, `{"lyrics_offset_ms":1.5}`,
		`{"lyrics_offset_ms":"100"}`, `{"lyrics_offset_ms":null}`, `{"compression":false,"lyrics_offset_ms":3001}`} {
		want(admin, "POST", body, http.StatusBadRequest, "")
	}
	want(guest, "GET", "", http.StatusOK, `{"compression":true,`)
	want(admin, "POST", `{"lyrics_offset_ms":-3000}`, http.StatusNoContent, "")
	want(admin, "POST", `{"compression":false,"lyrics_offset_ms":null}`, http.StatusNoContent, "")
	want(user, "GET", "", http.StatusOK, `"lyrics_offset_ms":-3000`)
	want(admin, "POST", `{"lyrics_offset_ms":3000}`, http.StatusNoContent, "")
	want(admin, "POST", `{"lyrics_offset_ms":0}`, http.StatusNoContent, "")
	want(guest, "GET", "", http.StatusOK, `"lyrics_offset_ms":0`)
	want(admin, "POST", `{"lyrics_offset_ms":250}`, http.StatusNoContent, "")
	again, err := preferences.Load(folder)
	if err != nil {
		t.Fatal(err)
	}
	if got := again.LyricsOffset(); got != 250 || again.Compression() {
		t.Errorf("saved %d, %v, want 250, false", got, again.Compression())
	}
}

// paired returns a browser of a new device with role.
func paired(t *testing.T, server *httptest.Server, devices *pairing.Store, role pairing.Role) func(method, path, body string) (int, string) {
	t.Helper()
	do := browser(t, server)
	_, joined := do("POST", "/api/join", `{"name":"`+role.String()+`"}`)
	var asked struct{ Number string }
	if err := json.Unmarshal([]byte(joined), &asked); err != nil {
		t.Fatal(err)
	}
	if err := devices.Accept(asked.Number, role); err != nil {
		t.Fatal(err)
	}
	return do
}

// deadlineRecorder is a recorder that takes a write limit, as a connection does.
type deadlineRecorder struct{ *httptest.ResponseRecorder }

// SetWriteDeadline accepts any limit.
func (*deadlineRecorder) SetWriteDeadline(time.Time) error { return nil }
