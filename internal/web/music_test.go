package web

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/music"
	"github.com/atamanahmet/lumadeck-gateway/internal/preferences"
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

// deadlineRecorder is a recorder that takes a write limit, as a connection does.
type deadlineRecorder struct{ *httptest.ResponseRecorder }

// SetWriteDeadline accepts any limit.
func (*deadlineRecorder) SetWriteDeadline(time.Time) error { return nil }
