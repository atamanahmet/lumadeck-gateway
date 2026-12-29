package web

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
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
	store := music.New(t.TempDir())
	if err := store.AddToAlbum("a", "cover.png", 3, strings.NewReader("png"), false); err != nil {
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
	if err := choices.SetCompression(false); err != nil {
		t.Fatal(err)
	}
	if got := get("application/json").Header().Get("Content-Encoding"); got != "" {
		t.Errorf("encoding while off = %q, want none", got)
	}
}

func TestStorage_IsSentToAUserAndNotToAGuest(t *testing.T) {
	devices := pairing.New(t.TempDir(), time.Now)
	store := music.New(filepath.Join(t.TempDir(), "music"))
	server := httptest.NewTLSServer(Handler(Config{Page: ui.Files, Devices: devices, Known: anyHost, Music: store}))
	defer server.Close()
	for _, role := range []pairing.Role{pairing.User, pairing.Guest} {
		do := browser(t, server)
		_, joined := do("POST", "/api/join", `{"name":"`+role.String()+`"}`)
		var asked struct{ Number string }
		if err := json.Unmarshal([]byte(joined), &asked); err != nil {
			t.Fatal(err)
		}
		if err := devices.Accept(asked.Number, role); err != nil {
			t.Fatal(err)
		}
		status, text := do("GET", "/api/storage", "")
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

// deadlineRecorder is a recorder that takes a write limit, as a connection does.
type deadlineRecorder struct{ *httptest.ResponseRecorder }

// SetWriteDeadline accepts any limit.
func (*deadlineRecorder) SetWriteDeadline(time.Time) error { return nil }
