package config

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestLoad_FileChangesOnlyWhatItNames(t *testing.T) {
	home, runtime := t.TempDir(), t.TempDir()
	path := filepath.Join(home, "gateway.json")

	defaults, err := Load(path, home, runtime)
	if err != nil || defaults.Port != 8443 || defaults.Player == "" {
		t.Fatalf("no file: %+v, %v", defaults, err)
	}
	if err := os.WriteFile(path, []byte(`{"port":9000,"hosts":["music.home"]}`), 0o600); err != nil {
		t.Fatal(err)
	}
	got, err := Load(path, home, runtime)
	if err != nil {
		t.Fatal(err)
	}
	if got.Port != 9000 || len(got.Hosts) != 1 || got.Player != defaults.Player || got.Folder != defaults.Folder {
		t.Errorf("Load = %+v", got)
	}
}

func TestLoad_RefusesBadFiles(t *testing.T) {
	home := t.TempDir()
	path := filepath.Join(home, "gateway.json")
	relative, err := json.Marshal(Config{Port: 8443, Folder: "state", Music: home})
	if err != nil {
		t.Fatal(err)
	}
	for _, content := range []string{
		`{"prot":9000}`,
		`{"port":0}`,
		`{"port":9000} x`,
		`{"hosts":["192.168.1.2"]}`,
		`{"hosts":["pi.local:8443"]}`,
		string(relative),
		``,
	} {
		if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
		if _, err := Load(path, home, ""); err == nil {
			t.Errorf("Load(%s) = nil, want an error", content)
		}
	}
}
