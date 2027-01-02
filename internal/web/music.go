package web

import (
	"errors"
	"io"
	"log"
	"net/http"
	"net/url"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/music"
	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
)

const (
	// idleLimit is how long an upload may stand still.
	idleLimit = 30 * time.Second
	// smallUpload is the largest file that takes the small upload slot.
	smallUpload = 4 << 20
)

// Music keeps uploaded files and lists them.
type Music interface {
	Add(name string, size int64, data io.Reader, replace music.Replace) error
	AddToAlbum(album, name string, size int64, data io.Reader, replace music.Replace) error
	Albums() ([]music.Album, error)
	Files(album string) ([]music.File, error)
	Cover(album string) (music.Cover, error)
	CoverFile(album, name string) (music.Cover, error)
	Space() (free, total uint64, err error)
}

/**
 * upload saves the body as the file named in the path, in an album folder when the
 * path has one. One small and one big upload can run at a time, an unknown length
 * counts as big. Only an admin replaces a cover. Lyrics are replaced with
 * ?replace=true.
 */
func upload(store Music) http.HandlerFunc {
	small, big := make(chan struct{}, 1), make(chan struct{}, 1)
	return func(w http.ResponseWriter, r *http.Request) {
		busy := big
		if r.ContentLength >= 0 && r.ContentLength <= smallUpload {
			busy = small
		}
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
		album, name := r.PathValue("album"), r.PathValue("name")
		body := &steadyReader{data: r.Body, control: control}
		replace := music.Replace{Cover: deviceOf(r).Role >= pairing.Admin, Lyrics: r.URL.Query().Get("replace") == "true"}
		var err error
		if album == "" {
			err = store.Add(name, r.ContentLength, body, replace)
		} else {
			err = store.AddToAlbum(album, name, r.ContentLength, body, replace)
		}
		if limit := control.SetWriteDeadline(time.Now().Add(writeLimit)); limit != nil {
			log.Printf("upload: set time limit: %v", limit)
		}
		switch {
		case errors.Is(err, music.ErrName), errors.Is(err, music.ErrAlbumName):
			http.Error(w, err.Error(), http.StatusBadRequest)
		case errors.Is(err, music.ErrExists):
			http.Error(w, err.Error(), http.StatusConflict)
		case errors.Is(err, music.ErrSize), errors.Is(err, music.ErrLyricsSize):
			http.Error(w, err.Error(), http.StatusRequestEntityTooLarge)
		case err != nil:
			log.Printf("upload: %v", err)
			http.Error(w, "upload failed", http.StatusInternalServerError)
		default:
			w.WriteHeader(http.StatusNoContent)
		}
	}
}

// albums lists the album folders.
func albums(store Music) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		list, err := store.Albums()
		if err != nil {
			failMusic(w, "albums", err)
			return
		}
		reply(w, list)
	}
}

// files lists the files of one album.
func files(store Music) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		list, err := store.Files(r.URL.Query().Get("album"))
		if err != nil {
			failMusic(w, "files", err)
			return
		}
		reply(w, list)
	}
}

/**
 * cover sends the cover of one album.
 */
func cover(store Music) http.HandlerFunc {
	return sendImage("cover", func(query url.Values) (music.Cover, error) {
		return store.Cover(query.Get("album"))
	})
}

/**
 * coverFile sends one picture of an album.
 */
func coverFile(store Music) http.HandlerFunc {
	return sendImage("cover file", func(query url.Values) (music.Cover, error) {
		return store.CoverFile(query.Get("album"), query.Get("name"))
	})
}

/**
 * sendImage sends the image that open gives for the query. The browser keeps it
 * and asks whether it changed.
 */
func sendImage(action string, open func(url.Values) (music.Cover, error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		image, err := open(r.URL.Query())
		if err != nil {
			failMusic(w, action, err)
			return
		}
		defer image.Close()
		w.Header().Set("Cache-Control", "private, no-cache")
		w.Header().Set("ETag", `"`+image.Version+`"`)
		steady := &steadyWriter{ResponseWriter: w, control: http.NewResponseController(w)}
		http.ServeContent(steady, r, image.Info.Name(), image.Info.ModTime(), image)
	}
}

/**
 * storage sends the free and total bytes of the disk that holds the music.
 */
func storage(store Music) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		free, total, err := store.Space()
		if err != nil {
			failMusic(w, "storage", err)
			return
		}
		reply(w, struct {
			Free  uint64 `json:"free"`
			Total uint64 `json:"total"`
		}{free, total})
	}
}

// failMusic answers with 404 for a missing album or cover. Other errors are only
// logged.
func failMusic(w http.ResponseWriter, action string, err error) {
	if errors.Is(err, music.ErrNotFound) {
		http.Error(w, err.Error(), http.StatusNotFound)
		return
	}
	log.Printf("%s: %v", action, err)
	http.Error(w, action+" failed", http.StatusInternalServerError)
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

// steadyWriter moves the write limit forward while data leaves.
type steadyWriter struct {
	http.ResponseWriter
	control *http.ResponseController
}

// Write sends the next part within writeLimit.
func (s *steadyWriter) Write(data []byte) (int, error) {
	if err := s.control.SetWriteDeadline(time.Now().Add(writeLimit)); err != nil {
		return 0, err
	}
	return s.ResponseWriter.Write(data)
}
