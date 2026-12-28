package web

import (
	"bytes"
	"errors"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/upstream"
)

// stream sends the events of the services until the browser leaves or its login ends.
// Each tick of check tests the login again and sends an empty comment, which
// finds browsers that are gone.
func stream(feed *upstream.Feed, devices finder, check func() <-chan time.Time) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		subscription := feed.Subscribe()
		defer subscription.Close()
		startStream(w)
		next := check()
		for {
			var message bytes.Buffer
			select {
			case <-r.Context().Done():
				return
			case <-subscription.Ready:
				for _, event := range subscription.Take() {
					fmt.Fprintf(&message, "event: %s\ndata: %s\n\n", event.Source, event.Data)
				}
			case <-next:
				if _, ok := loggedIn(r, devices); !ok {
					return
				}
				message.WriteString(": \n\n")
				next = check()
			}
			if err := push(w, message.Bytes()); err != nil {
				return
			}
		}
	}
}

func startStream(w http.ResponseWriter) {
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store")
}

// push writes and flushes data with a time limit. The limit is cleared after, as
// HTTP/2 would otherwise reset an idle stream.
func push(w http.ResponseWriter, data []byte) error {
	control := http.NewResponseController(w)
	if err := control.SetWriteDeadline(time.Now().Add(writeLimit)); err != nil {
		log.Printf("event stream: set time limit: %v", err)
		return err
	}
	_, err := w.Write(data)
	return errors.Join(err, control.Flush(), control.SetWriteDeadline(time.Time{}))
}
