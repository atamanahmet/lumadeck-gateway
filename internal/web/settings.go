package web

import (
	"errors"
	"log"
	"net/http"

	"github.com/atamanahmet/lumadeck-gateway/internal/preferences"
)

// Preferences keeps the settings an admin changes in the page.
type Preferences interface {
	Compression() bool
	UploadTypes() []string
	LyricsOffset() int
	Update(change preferences.Change) error
}

type settingsBody struct {
	Compression  *bool    `json:"compression"`
	UploadTypes  []string `json:"upload_types"`
	LyricsOffset *int     `json:"lyrics_offset_ms"`
}

// showSettings sends the current settings.
func showSettings(choices Preferences) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		on, offset := choices.Compression(), choices.LyricsOffset()
		reply(w, settingsBody{Compression: &on, UploadTypes: choices.UploadTypes(), LyricsOffset: &offset})
	}
}

// changeSettings saves the settings in the body.
func changeSettings(choices Preferences) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var request settingsBody
		if !decode(w, r, &request) {
			return
		}
		if request.Compression == nil && request.UploadTypes == nil && request.LyricsOffset == nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		err := choices.Update(preferences.Change(request))
		if errors.Is(err, preferences.ErrUploadType) || errors.Is(err, preferences.ErrLyricsOffset) {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		if err != nil {
			log.Printf("settings: %v", err)
			http.Error(w, "saving failed", http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}
