package web

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/upstream"
)

// Commander sends one request to a service and returns its reply.
type Commander interface {
	Do(ctx context.Context, request map[string]json.RawMessage) (map[string]json.RawMessage, error)
}

/**
 * WithSlow sends the art and lyrics commands to slow and all others to player.
 * They can take long, so slow needs its own connection to hold up no other command.
 */
func WithSlow(player, slow Commander) Commander {
	return slowSplit{player: player, slow: slow}
}

type slowSplit struct{ player, slow Commander }

// Do sends request to the sender of its command.
func (s slowSplit) Do(ctx context.Context, request map[string]json.RawMessage) (map[string]json.RawMessage, error) {
	var cmd string
	if json.Unmarshal(request["cmd"], &cmd) == nil && (strings.HasPrefix(cmd, "art.") || cmd == "lyrics.get") {
		return s.slow.Do(ctx, request)
	}
	return s.player.Do(ctx, request)
}

// command passes one request line to a service and returns its reply line, when
// the role of the device allows the command. Only v, id, cmd and args are passed
// on. It clears the limits of guard while it waits, as a reply can take longer.
func command(name string, service Commander) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, upstream.MaxLine))
		var request map[string]json.RawMessage
		var cmd string
		if err != nil || json.Unmarshal(body, &request) != nil || request["v"] == nil || request["id"] == nil ||
			json.Unmarshal(request["cmd"], &cmd) != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		for key := range request {
			if key != "v" && key != "id" && key != "cmd" && key != "args" {
				delete(request, key)
			}
		}
		control := http.NewResponseController(w)
		if err := errors.Join(control.SetReadDeadline(time.Time{}), control.SetWriteDeadline(time.Time{})); err != nil {
			log.Printf("%s: clear time limit: %v", name, err)
			http.Error(w, "server error", http.StatusInternalServerError)
			return
		}
		var reply any
		if cmd == "subscribe" {
			reply = failure(request, "unknown_command", "the gateway owns the subscriptions")
		} else if !may(deviceOf(r).Role, cmd) {
			reply = failure(request, "not_allowed", "your role does not allow this")
		} else if reply, err = service.Do(r.Context(), request); err != nil {
			log.Printf("%s: %v", name, err)
			reply = failure(request, "unavailable", "the service cannot be reached")
		}
		if err := control.SetWriteDeadline(time.Now().Add(writeLimit)); err != nil {
			log.Printf("%s: set time limit: %v", name, err)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		if err := json.NewEncoder(w).Encode(reply); err != nil {
			log.Printf("%s: send reply: %v", name, err)
		}
	}
}

// failure is a failed reply to request, in the form of both protocols.
func failure(request map[string]json.RawMessage, code, message string) map[string]any {
	return map[string]any{
		"v": 1, "id": request["id"], "ok": false,
		"error": map[string]string{"code": code, "message": message},
	}
}
