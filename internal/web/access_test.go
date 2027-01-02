package web

import (
	"testing"

	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
)

func TestMay_CommandsByRole(t *testing.T) {
	for cmd, lowest := range map[string]pairing.Role{
		"player.seek": pairing.Guest, "library.songs": pairing.Guest, "library.play": pairing.Guest, "playlist.get": pairing.Guest,
		"playlist.add": pairing.User, "lyrics.get": pairing.Guest, "library.delete": pairing.Admin, "playlist.remove": pairing.Admin,
		"screen.set_picture": pairing.Admin,
	} {
		for _, role := range []pairing.Role{pairing.Guest, pairing.User, pairing.Admin} {
			if got, want := may(role, cmd), role >= lowest; got != want {
				t.Errorf("may(%v, %q) = %v, want %v", role, cmd, got, want)
			}
		}
	}
}
