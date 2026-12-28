package web

import (
	"errors"
	"io"
	"log"
	"net/http"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/music"
)

// idleLimit is how long an upload may stand still.
const idleLimit = 30 * time.Second

// Music keeps uploaded files.
type Music interface {
	Add(name string, size int64, data io.Reader) error
}

// upload saves the body as the file named in the path. One upload runs at a time.
func upload(store Music) http.HandlerFunc {
	busy := make(chan struct{}, 1)
	return func(w http.ResponseWriter, r *http.Request) {
		select {
		case busy <- struct{}{}:
			defer func() { <-busy }()
		default:
			http.Error(w, "another upload is running", http.StatusServiceUnavailable)
			return
		}
		control := http.NewResponseController(w)
		if err := control.SetWriteDeadline(time.Time{}); err != nil {
			log.Printf("upload: clear time limit: %v", err)
		}
		err := store.Add(r.PathValue("name"), r.ContentLength, &steadyReader{data: r.Body, control: control})
		if limit := control.SetWriteDeadline(time.Now().Add(writeLimit)); limit != nil {
			log.Printf("upload: set time limit: %v", limit)
		}
		switch {
		case errors.Is(err, music.ErrName):
			http.Error(w, err.Error(), http.StatusBadRequest)
		case errors.Is(err, music.ErrExists):
			http.Error(w, err.Error(), http.StatusConflict)
		case errors.Is(err, music.ErrSize):
			http.Error(w, err.Error(), http.StatusRequestEntityTooLarge)
		case err != nil:
			log.Printf("upload: %v", err)
			http.Error(w, "upload failed", http.StatusInternalServerError)
		default:
			w.WriteHeader(http.StatusNoContent)
		}
	}
}

// steadyReader moves the read limit forward while data arrives.
type steadyReader struct {
	data    io.Reader
	control *http.ResponseController
}

// Read reads the next part within idleLimit.
func (s *steadyReader) Read(into []byte) (int, error) {
	if err := s.control.SetReadDeadline(time.Now().Add(idleLimit)); err != nil {
		return 0, err
	}
	return s.data.Read(into)
}
