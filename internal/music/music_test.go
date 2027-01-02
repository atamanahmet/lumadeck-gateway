package music

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestStore_AddKeepsFilesInsideTheFolderAndNeverReplaces(t *testing.T) {
	folder := t.TempDir()
	store := newStore(folder)
	for _, name := range []string{"../a.mp3", "a/b.mp3", `a\b.mp3`, ".hidden.mp3", "run.sh", "a.mp3\n", ""} {
		if err := store.Add(name, 1, strings.NewReader("x"), Replace{}); !errors.Is(err, ErrName) {
			t.Errorf("Add(%q) = %v, want ErrName", name, err)
		}
	}
	if err := store.Add("song.FLAC", 3, strings.NewReader("one"), Replace{}); err != nil {
		t.Fatal(err)
	}
	if err := store.Add("song.FLAC", 3, strings.NewReader("two"), Replace{}); !errors.Is(err, ErrExists) {
		t.Errorf("second Add = %v, want ErrExists", err)
	}
	if err := store.Add("short.mp3", 9, strings.NewReader("cut"), Replace{}); err == nil {
		t.Error("Add of a cut upload = nil, want an error")
	}
	got, err := os.ReadFile(filepath.Join(folder, "song.FLAC"))
	entries, listed := os.ReadDir(folder)
	if err != nil || listed != nil || string(got) != "one" || len(entries) != 1 {
		t.Errorf("content %q, %d files, want \"one\" and 1", got, len(entries))
	}
}

func TestStore_AddKeepsSpaceFree(t *testing.T) {
	store := newStore(t.TempDir())
	store.space = func(string) (uint64, uint64, error) { return reserve, 2 * reserve, nil }
	if err := store.Add("a.mp3", 1, strings.NewReader("x"), Replace{}); !errors.Is(err, ErrSize) {
		t.Errorf("Add on a full disk = %v, want ErrSize", err)
	}
}

func TestStore_SpaceReportsTheFolderFileSystem(t *testing.T) {
	folder := filepath.Join(t.TempDir(), "music")
	store := newStore(folder)
	store.space = func(asked string) (uint64, uint64, error) {
		if _, err := os.Stat(asked); asked != folder || err != nil {
			t.Errorf("space of %q, %v, want the made folder %q", asked, err, folder)
		}
		return 1, 2, nil
	}
	if free, total, err := store.Space(); err != nil || free != 1 || total != 2 {
		t.Errorf("Space() = %d, %d, %v, want 1, 2", free, total, err)
	}
}

// lateReader runs before, then reads data.
type lateReader struct {
	before func()
	data   io.Reader
}

// Read runs before once, then reads.
func (r *lateReader) Read(into []byte) (int, error) {
	if r.before != nil {
		r.before()
		r.before = nil
	}
	return r.data.Read(into)
}

func TestStore_TwoCoverUploadsAtOnceKeepOneCover(t *testing.T) {
	store := newStore(t.TempDir())
	slow := &lateReader{data: strings.NewReader("jpg"), before: func() {
		if err := store.AddToAlbum("album", "cover.png", 3, strings.NewReader("png"), Replace{}); err != nil {
			t.Error(err)
		}
	}}
	if err := store.AddToAlbum("album", "cover.jpg", 3, slow, Replace{}); !errors.Is(err, ErrExists) {
		t.Errorf("the later cover = %v, want ErrExists", err)
	}
	if files, err := store.Files("album"); err != nil || len(files) != 1 || files[0].Name != "cover.png" {
		t.Errorf("Files = %v, %v, want only cover.png", files, err)
	}
}

func TestStore_LyricsAreAlwaysTakenSmallAndInLowercase(t *testing.T) {
	folder := t.TempDir()
	store := New(folder, func() []string { return nil })
	if err := store.Add("Root.LRC", 1, strings.NewReader("x"), Replace{}); err != nil {
		t.Fatal(err)
	}
	if err := add(store, "album", "01 Song.Lrc", "one", false); err != nil {
		t.Fatal(err)
	}
	if err := add(store, "album", "01 Song.lrc", "two", true); !errors.Is(err, ErrExists) {
		t.Errorf("second lyrics = %v, want ErrExists", err)
	}
	full := strings.Repeat("x", maxLyrics)
	if err := add(store, "album", "full.lrc", full, false); err != nil {
		t.Errorf("lyrics of %d bytes = %v, want nil", len(full), err)
	}
	if err := add(store, "new", "big.lrc", full+"x", false); !errors.Is(err, ErrLyricsSize) {
		t.Errorf("album lyrics over the limit = %v, want ErrLyricsSize", err)
	}
	if err := store.Add("big.lrc", maxLyrics+1, strings.NewReader(full+"x"), Replace{}); !errors.Is(err, ErrLyricsSize) {
		t.Errorf("root lyrics over the limit = %v, want ErrLyricsSize", err)
	}
	for name, want := range map[string]string{"Root.lrc": "x", "album/01 Song.lrc": "one"} {
		if got, err := os.ReadFile(filepath.Join(folder, name)); err != nil || string(got) != want {
			t.Errorf("%s = %q, %v, want %q", name, got, err, want)
		}
	}
	files, err := store.Files("album")
	if err != nil || len(files) != 2 || files[0].Name != "01 Song.lrc" {
		t.Errorf("Files(album) = %v, %v, want 01 Song.lrc and full.lrc", files, err)
	}
	if albums, err := store.Albums(); err != nil || len(albums) != 1 {
		t.Errorf("Albums() = %v, %v, want only album", albums, err)
	}
}

func TestStore_OnlyLyricsAreReplacedWhenAsked(t *testing.T) {
	folder := t.TempDir()
	store := newStore(folder)
	all := Replace{Cover: true, Lyrics: true}
	album := func(name, content string, size int, replace Replace) error {
		return store.AddToAlbum("album", name, int64(size), strings.NewReader(content), replace)
	}
	root := func(name, content string, replace Replace) error {
		return store.Add(name, int64(len(content)), strings.NewReader(content), replace)
	}
	for _, name := range []string{"a.lrc", "a.flac", "booklet.jpg"} {
		if err := album(name, "old", 3, all); err != nil {
			t.Fatal(err)
		}
	}
	for _, name := range []string{"a.lrc", "a.flac"} {
		if err := root(name, "old", all); err != nil {
			t.Fatal(err)
		}
	}
	for _, name := range []string{"a.flac", "booklet.jpg"} {
		if err := album(name, "new", 3, all); !errors.Is(err, ErrExists) {
			t.Errorf("replace of %s = %v, want ErrExists", name, err)
		}
	}
	if err := root("a.flac", "new", all); !errors.Is(err, ErrExists) {
		t.Errorf("replace of root a.flac = %v, want ErrExists", err)
	}
	if err := album("a.lrc", "new", 3, Replace{Cover: true}); !errors.Is(err, ErrExists) {
		t.Errorf("lyrics without replace = %v, want ErrExists", err)
	}
	if err := album("a.lrc", "cut", 9, all); err == nil {
		t.Error("cut replacement = nil, want an error")
	}
	if got, err := os.ReadFile(filepath.Join(folder, "album", "a.lrc")); err != nil || string(got) != "old" {
		t.Errorf("after a cut replacement = %q, %v, want old", got, err)
	}
	if err := album("a.LRC", "new", 3, Replace{Lyrics: true}); err != nil {
		t.Errorf("album replacement = %v, want nil", err)
	}
	if err := root("a.lrc", "new", Replace{Lyrics: true}); err != nil {
		t.Errorf("root replacement = %v, want nil", err)
	}
	for name, want := range map[string]string{"a.lrc": "new", "a.flac": "old", "album/a.lrc": "new", "album/a.flac": "old", "album/booklet.jpg": "old"} {
		if got, err := os.ReadFile(filepath.Join(folder, name)); err != nil || string(got) != want {
			t.Errorf("%s = %q, %v, want %q", name, got, err, want)
		}
	}
	if entries, err := os.ReadDir(filepath.Join(folder, "album")); err != nil || len(entries) != 3 {
		t.Errorf("album holds %d files, %v, want 3", len(entries), err)
	}
}

// newStore returns a store that takes flac, mp3 and txt files.
func newStore(folder string) *Store {
	return New(folder, func() []string { return []string{"flac", "mp3", "txt"} })
}

func TestStore_UploadsTakeTheCurrentTypesAndPictures(t *testing.T) {
	types := []string{"ape"}
	store := New(t.TempDir(), func() []string { return types })
	for _, name := range []string{"a.APE", "booklet-01.jpg", "art-2.jpeg", "cover.png"} {
		if err := add(store, "album", name, "x", false); err != nil {
			t.Errorf("AddToAlbum(%q) = %v, want nil", name, err)
		}
	}
	types = []string{}
	for _, name := range []string{"b.ape", "c.flac", "notes.pdf", "ape"} {
		if err := add(store, "new", name, "x", false); !errors.Is(err, ErrName) {
			t.Errorf("AddToAlbum(%q) = %v, want ErrName", name, err)
		}
		if err := store.Add(name, 1, strings.NewReader("x"), Replace{}); !errors.Is(err, ErrName) {
			t.Errorf("Add(%q) = %v, want ErrName", name, err)
		}
	}
	albums, err := store.Albums()
	if err != nil || len(albums) != 1 {
		t.Errorf("Albums() = %v, %v, want only album", albums, err)
	}
	if files, err := store.Files("album"); err != nil || len(files) != 4 {
		t.Errorf("Files(album) = %v, %v, want the 4 saved files", files, err)
	}
}
