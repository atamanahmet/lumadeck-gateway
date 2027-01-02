package web

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
	"github.com/atamanahmet/lumadeck-gateway/internal/ui"
	"github.com/atamanahmet/lumadeck-gateway/internal/units"
)

// fakeUnits records what it is asked. Only "player" and "gateway" are known.
type fakeUnits struct {
	asked  chan string
	broken bool
}

// Has knows two names.
func (fakeUnits) Has(name string) bool { return name == "player" || name == units.Gateway }

// Status returns one service.
func (fakeUnits) Status(context.Context) (units.Report, error) {
	return units.Report{At: 1, Services: []units.Service{{Name: "player", State: units.Dropped}}}, nil
}

// Control records the action and name.
func (f fakeUnits) Control(_ context.Context, action units.Action, name string) error {
	if f.broken {
		return errors.New("no systemd")
	}
	f.asked <- action.String() + " " + name
	return nil
}

func TestServices_AreForUsersAndAdminsOnly(t *testing.T) {
	devices := pairing.New(t.TempDir(), time.Now)
	deck := fakeUnits{asked: make(chan string, 16)}
	server := httptest.NewTLSServer(Handler(Config{Page: ui.Files, Devices: devices, Known: anyHost, Units: deck}))
	defer server.Close()
	for _, role := range []pairing.Role{pairing.Guest, pairing.User, pairing.Admin} {
		do := paired(t, server, devices, role)
		read, accepted, unknown, refused := http.StatusOK, http.StatusAccepted, http.StatusNotFound, http.StatusBadRequest
		if role == pairing.Guest {
			read, accepted, unknown, refused = http.StatusForbidden, http.StatusForbidden, http.StatusForbidden, http.StatusForbidden
		}
		for _, request := range []struct {
			method, path string
			want         int
		}{
			{"GET", "/api/services", read},
			{"POST", "/api/services/player/restart", accepted},
			{"POST", "/api/services/player/stop", accepted},
			{"POST", "/api/services/player/start", accepted},
			{"POST", "/api/services/gateway/restart", accepted},
			{"POST", "/api/services/gateway/start", accepted},
			{"POST", "/api/services/gateway/stop", refused},
			{"POST", "/api/services/lumadeckd/restart", unknown},
			{"POST", "/api/services/lumadeckd/stop", unknown},
			{"POST", "/api/services/lumadeckd/start", unknown},
		} {
			if got, _ := do(request.method, request.path, ""); got != request.want {
				t.Errorf("%s %s %s = %d, want %d", role, request.method, request.path, got, request.want)
			}
		}
	}
	var got []string
	for range 10 {
		select {
		case asked := <-deck.asked:
			got = append(got, asked)
		case <-time.After(time.Second):
			t.Fatalf("asked %v, want 10", got)
		}
	}
	slices.Sort(got)
	var want []string
	for _, asked := range []string{"restart gateway", "restart player", "start gateway", "start player", "stop player"} {
		want = append(want, asked, asked)
	}
	if !slices.Equal(got, want) || len(deck.asked) != 0 {
		t.Errorf("asked %v, want %v", got, want)
	}
}

func TestServices_AFailedSystemctlIsABadGateway(t *testing.T) {
	devices := pairing.New(t.TempDir(), time.Now)
	server := httptest.NewTLSServer(Handler(Config{Page: ui.Files, Devices: devices, Known: anyHost, Units: fakeUnits{broken: true}}))
	defer server.Close()
	user := paired(t, server, devices, pairing.User)
	for _, path := range []string{"/api/services/player/restart", "/api/services/player/stop", "/api/services/player/start"} {
		if got, _ := user("POST", path, ""); got != http.StatusBadGateway {
			t.Errorf("POST %s = %d, want %d", path, got, http.StatusBadGateway)
		}
	}
}
