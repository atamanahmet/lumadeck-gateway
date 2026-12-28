package power

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"testing"
)

type service struct {
	got  *[]string
	down bool
}

func (s service) Do(_ context.Context, request map[string]json.RawMessage) (map[string]json.RawMessage, error) {
	*s.got = append(*s.got, string(request["cmd"])+string(request["args"]))
	if s.down {
		return nil, errors.New("down")
	}
	return map[string]json.RawMessage{"ok": json.RawMessage("true")}, nil
}

func TestPower_ToggleAlternatesAndOneDownServiceDoesNotStopTheOther(t *testing.T) {
	var got []string
	power := New(service{got: &got, down: true}, service{got: &got})

	if err := power.Toggle(context.Background()); err == nil {
		t.Error("Standby with the player down = nil, want an error")
	}
	if err := power.Toggle(context.Background()); err != nil {
		t.Errorf("Wake = %v", err)
	}

	want := []string{`"player.stop"`, `"screen.set_mode"{"mode":"off"}`, `"screen.set_mode"{"mode":"auto"}`}
	if !slices.Equal(got, want) {
		t.Errorf("commands %v, want %v", got, want)
	}
}
