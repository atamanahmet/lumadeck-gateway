package web

import (
	"context"
	"log"
	"net/http"
	"time"
)

// Power does the power actions.
type Power interface {
	Standby(ctx context.Context) error
	Wake(ctx context.Context) error
	Restart(ctx context.Context) error
	Shutdown(ctx context.Context) error
}

// system runs one of the fixed power actions. Only the name of the action comes
// from the browser.
func system(power Power) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Action string `json:"action"`
		}
		if !decode(w, r, &request) {
			return
		}
		action, ok := map[string]func(context.Context) error{
			"standby":  power.Standby,
			"wake":     power.Wake,
			"restart":  power.Restart,
			"shutdown": power.Shutdown,
		}[request.Action]
		if !ok {
			http.Error(w, "unknown action", http.StatusBadRequest)
			return
		}
		control := http.NewResponseController(w)
		if err := control.SetWriteDeadline(time.Time{}); err != nil {
			log.Printf("system: clear time limit: %v", err)
		}
		err := action(r.Context())
		if limit := control.SetWriteDeadline(time.Now().Add(writeLimit)); limit != nil {
			log.Printf("system: set time limit: %v", limit)
		}
		if err != nil {
			log.Printf("system %s: %v", request.Action, err)
			http.Error(w, request.Action+" failed", http.StatusBadGateway)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}
