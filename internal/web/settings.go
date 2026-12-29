package web

import (
	"log"
	"net/http"
)

// Preferences keeps the settings an admin changes in the page.
type Preferences interface {
	Compression() bool
	SetCompression(on bool) error
}

type settingsBody struct {
	Compression *bool `json:"compression"`
}

// showSettings sends the current settings.
func showSettings(preferences Preferences) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		on := preferences.Compression()
		reply(w, settingsBody{Compression: &on})
	}
}

// changeSettings saves the settings in the body.
func changeSettings(preferences Preferences) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var request settingsBody
		if !decode(w, r, &request) {
			return
		}
		if request.Compression == nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		if err := preferences.SetCompression(*request.Compression); err != nil {
			log.Printf("settings: %v", err)
			http.Error(w, "saving failed", http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}
