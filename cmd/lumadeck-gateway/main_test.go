package main

import (
	"bytes"
	"strings"
	"testing"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/config"
	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
)

func TestRun_AcceptListAndUnpair(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	output := func(args ...string) string {
		t.Helper()
		var out bytes.Buffer
		if err := run(args, &out); err != nil {
			t.Fatalf("run(%v) = %v", args, err)
		}
		return out.String()
	}
	settings, err := config.Load("missing", home, "")
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := pairing.New(settings.Folder, time.Now).Ask("my phone", ""); err != nil {
		t.Fatal(err)
	}

	number, name, _ := strings.Cut(strings.TrimSpace(output("requests")), " ")
	if name != "my phone" {
		t.Fatalf("requests shows %q", name)
	}
	output("accept", number, "admin")
	if got := output("devices"); got != "admin my phone\n" {
		t.Errorf("devices = %q", got)
	}
	if got := output("unpair", "my phone"); got != "removed 1\n" {
		t.Errorf("unpair = %q", got)
	}
	if got := output("devices"); got != "" {
		t.Errorf("devices after unpair = %q", got)
	}
	if err := run([]string{"unpair", "my phone"}, &bytes.Buffer{}); err == nil {
		t.Error("second unpair = nil, want an error")
	}
}
