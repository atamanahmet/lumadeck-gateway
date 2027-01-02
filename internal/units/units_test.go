package units

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"testing"
	"testing/fstest"
)

const shown = `Id=lumadeckd.service
LoadState=loaded
ActiveState=active
SubState=running
MainPID=42
NRestarts=2

Id=lumadeck-mpv.service
LoadState=loaded
ActiveState=activating
SubState=auto-restart
MainPID=0
NRestarts=7

Id=lumadeck-screen.service
LoadState=not-found
ActiveState=inactive
SubState=dead
MainPID=0
NRestarts=0

Id=lumadeck-gateway.service
LoadState=loaded
ActiveState=active
SubState=running
MainPID=43
NRestarts=0
`

func TestUnits_StatusReadsSystemctlAndProc(t *testing.T) {
	deck := &Units{
		proc: fstest.MapFS{
			"uptime":  {Data: []byte("1000.50 900.00\n")},
			"42/stat": {Data: []byte("42 (a ) b) S 1 42 42 0 -1 0 0 0 0 0 1000 234 0 0 20 0 1 0 10000 9999 2304 0\n")},
		},
		page: 4096,
		run:  func(context.Context, ...string) ([]byte, error) { return []byte(shown), nil },
	}
	report, err := deck.Status(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	got, err := json.Marshal(report)
	if err != nil {
		t.Fatal(err)
	}
	want := `{"at_s":1000.5,"services":[` +
		`{"name":"player","state":"live","up_s":900,"cpu_s":12.34,"rss_bytes":9437184,"restarts":2},` +
		`{"name":"mpv","state":"dropped","restarts":7},` +
		`{"name":"screen","state":"missing","restarts":0},` +
		`{"name":"gateway","state":"dropped","restarts":0}]}`
	if string(got) != want {
		t.Errorf("status = %s, want %s", got, want)
	}
}

func TestUnits_AServiceThatIsNotRunningIsDropped(t *testing.T) {
	for _, test := range []struct{ active, sub, pid string }{
		{"inactive", "dead", "0"},
		{"deactivating", "stop-sigterm", "42"},
		{"activating", "start-pre", "0"},
		{"activating", "start", "42"},
		{"failed", "failed", "0"},
	} {
		deck := &Units{}
		values := map[string]string{"LoadState": "loaded", "ActiveState": test.active, "SubState": test.sub, "MainPID": test.pid, "NRestarts": "0"}
		got, err := deck.service("player", values, 1)
		if err != nil || got.State != Dropped || got.Usage != nil {
			t.Errorf("service(%v) = %v, %v, want dropped", test, got, err)
		}
	}
}

func TestUnits_ControlGivesSystemctlOnlyListedUnits(t *testing.T) {
	var ran [][]string
	deck := &Units{run: func(_ context.Context, args ...string) ([]byte, error) {
		ran = append(ran, args)
		return nil, nil
	}}
	for _, name := range []string{"lumadeckd", "player.service", "--all", ""} {
		if err := deck.Control(context.Background(), Stop, name); !errors.Is(err, ErrUnknown) || deck.Has(name) {
			t.Errorf("Control(stop, %q) = %v, want ErrUnknown", name, err)
		}
	}
	if err := deck.Control(context.Background(), 0, "mpv"); err == nil {
		t.Error("Control(no action, mpv) = nil, want an error")
	}
	var want [][]string
	for action, verb := range map[Action]string{Restart: "restart", Stop: "stop", Start: "start"} {
		if err := deck.Control(context.Background(), action, "mpv"); err != nil {
			t.Fatal(err)
		}
		want = append(want, []string{"--user", verb, "--no-block", "lumadeck-mpv.service"})
	}
	if !slices.EqualFunc(ran, want, slices.Equal) {
		t.Errorf("ran %v, want %v", ran, want)
	}
}
