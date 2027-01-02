package web

import (
	"context"
	"log"
	"net/http"

	"github.com/atamanahmet/lumadeck-gateway/internal/units"
)

// Units reports and controls the services of the deck.
type Units interface {
	Has(name string) bool
	Status(ctx context.Context) (units.Report, error)
	Control(ctx context.Context, action units.Action, name string) error
}

/**
 * services sends the state and use of every service.
 */
func services(deck Units) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		report, err := deck.Status(r.Context())
		if err != nil {
			log.Printf("services: %v", err)
			http.Error(w, "services failed", http.StatusInternalServerError)
			return
		}
		reply(w, report)
	}
}

/**
 * control does action on the service named in the path. The gateway cannot be
 * stopped, as the page could not start it again. The reply for a restart of the
 * gateway leaves before the restart, as the restart ends this program.
 */
func control(deck Units, action units.Action) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		name := r.PathValue("name")
		if !deck.Has(name) {
			http.Error(w, "unknown service", http.StatusNotFound)
			return
		}
		if action == units.Stop && name == units.Gateway {
			http.Error(w, "the gateway cannot be stopped", http.StatusBadRequest)
			return
		}
		log.Printf("%s %s asked by %q", action, name, deviceOf(r).Name)
		ctx := r.Context()
		if action == units.Restart && name == units.Gateway {
			w.WriteHeader(http.StatusAccepted)
			if err := http.NewResponseController(w).Flush(); err != nil {
				log.Printf("%s %s: send reply: %v", action, name, err)
			}
			if err := deck.Control(context.WithoutCancel(ctx), action, name); err != nil {
				log.Printf("%s %s: %v", action, name, err)
			}
			return
		}
		if err := deck.Control(ctx, action, name); err != nil {
			log.Printf("%s %s: %v", action, name, err)
			http.Error(w, action.String()+" failed", http.StatusBadGateway)
			return
		}
		w.WriteHeader(http.StatusAccepted)
	}
}
