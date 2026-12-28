package music

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestStore_AddKeepsFilesInsideTheFolderAndNeverReplaces(t *testing.T) {
	folder := t.TempDir()
	store := New(folder)
	for _, name := range []string{"../a.mp3", "a/b.mp3", `a\b.mp3`, ".hidden.mp3", "run.sh", "a.mp3\n", ""} {
		if err := store.Add(name, 1, strings.NewReader("x")); !errors.Is(err, ErrName) {
			t.Errorf("Add(%q) = %v, want ErrName", name, err)
		}
	}
	if err := store.Add("song.FLAC", 3, strings.NewReader("one")); err != nil {
		t.Fatal(err)
	}
	if err := store.Add("song.FLAC", 3, strings.NewReader("two")); !errors.Is(err, ErrExists) {
		t.Errorf("second Add = %v, want ErrExists", err)
	}
	if err := store.Add("short.mp3", 9, strings.NewReader("cut")); err == nil {
		t.Error("Add of a cut upload = nil, want an error")
	}
	got, err := os.ReadFile(filepath.Join(folder, "song.FLAC"))
	entries, listed := os.ReadDir(folder)
	if err != nil || listed != nil || string(got) != "one" || len(entries) != 1 {
		t.Errorf("content %q, %d files, want \"one\" and 1", got, len(entries))
	}
}

func TestStore_AddKeepsSpaceFree(t *testing.T) {
	store := New(t.TempDir())
	store.free = func(string) (uint64, error) { return reserve, nil }
	if err := store.Add("a.mp3", 1, strings.NewReader("x")); !errors.Is(err, ErrSize) {
		t.Errorf("Add on a full disk = %v, want ErrSize", err)
	}
}
