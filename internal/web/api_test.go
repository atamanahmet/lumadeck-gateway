package web

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
)

type downService struct{}

func (downService) Do(context.Context, map[string]json.RawMessage) (map[string]json.RawMessage, error) {
	return nil, errors.New("down")
}

func TestCommand_AnswersWithoutAService(t *testing.T) {
	send := command("player", downService{})
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user := pairing.Device{Role: pairing.User}
		send(w, r.WithContext(context.WithValue(r.Context(), deviceKey{}, user)))
	}))
	defer server.Close()
	for _, test := range []struct {
		body   string
		status int
		code   string
	}{
		{body: `{"v":1,"id":"a","cmd":"player.play"}`, status: http.StatusOK, code: "unavailable"},
		{body: `{"v":1,"id":"a","cmd":"subscribe"}`, status: http.StatusOK, code: "unknown_command"},
		{body: `{"v":1,"cmd":"player.play"}`, status: http.StatusBadRequest},
		{body: `{"v":1,"id":"a","cmd":"x"}{}`, status: http.StatusBadRequest},
	} {
		response, err := server.Client().Post(server.URL, "application/json", strings.NewReader(test.body))
		if err != nil {
			t.Fatal(err)
		}
		var reply struct {
			Error struct{ Code string }
		}
		if response.StatusCode == http.StatusOK {
			if err := json.NewDecoder(response.Body).Decode(&reply); err != nil {
				t.Fatal(err)
			}
		}
		response.Body.Close()
		if response.StatusCode != test.status || reply.Error.Code != test.code {
			t.Errorf("POST %s = %d %q, want %d %q", test.body, response.StatusCode, reply.Error.Code, test.status, test.code)
		}
	}
}
