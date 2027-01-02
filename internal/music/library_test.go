package music

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func add(store *Store, album, name, content string, replaceCover bool) error {
	return store.AddToAlbum(album, name, int64(len(content)), strings.NewReader(content), Replace{Cover: replaceCover})
}

func TestStore_AddToAlbumKeepsNamesSafeAndLeavesNoEmptyFolder(t *testing.T) {
	folder := t.TempDir()
	store := newStore(folder)
	for _, names := range [][2]string{{"..", "a.flac"}, {".hidden", "a.flac"}, {"a/b", "a.flac"}, {"album", "../a"},
		{"album", ".a"}, {"album", "saved.M3U"}, {"Saved.m3u", "a.flac"}} {
		if err := add(store, names[0], names[1], "x", false); !errors.Is(err, ErrAlbumName) {
			t.Errorf("AddToAlbum(%q, %q) = %v, want ErrAlbumName", names[0], names[1], err)
		}
	}
	if err := store.AddToAlbum("cut", "a.flac", 9, strings.NewReader("x"), Replace{}); err == nil {
		t.Error("cut upload = nil, want an error")
	}
	if _, err := os.Stat(filepath.Join(folder, "cut")); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("folder of a failed upload: %v, want none", err)
	}
	if err := add(store, "album", "notes.txt", "one", false); err != nil {
		t.Fatal(err)
	}
	if err := add(store, "album", "notes.txt", "two", true); !errors.Is(err, ErrExists) {
		t.Errorf("second upload = %v, want ErrExists", err)
	}
	files, err := store.Files("album")
	if err != nil || len(files) != 1 || files[0] != (File{Name: "notes.txt", Size: 3}) {
		t.Errorf("Files = %v, %v, want notes.txt of 3 bytes", files, err)
	}
}

func TestStore_OnlyAReplaceChangesACover(t *testing.T) {
	store := newStore(t.TempDir())
	if err := add(store, "album", "cover.jpg", "one", false); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"cover.jpg", "cover.png"} {
		if err := add(store, "album", name, "two", false); !errors.Is(err, ErrExists) {
			t.Errorf("add %s = %v, want ErrExists", name, err)
		}
	}
	if err := add(store, "album", "cover.png", "three", true); err != nil {
		t.Fatal(err)
	}
	cover, err := store.Cover("album")
	if err != nil {
		t.Fatal(err)
	}
	defer cover.Close()
	got, err := io.ReadAll(cover)
	files, listed := store.Files("album")
	if err != nil || listed != nil || string(got) != "three" || len(files) != 1 {
		t.Errorf("cover %q, %d files, want \"three\" and 1", got, len(files))
	}
}

func TestStore_NoPathLeavesTheFolder(t *testing.T) {
	outside, folder := t.TempDir(), t.TempDir()
	store := newStore(folder)
	if err := os.WriteFile(filepath.Join(outside, "cover.jpg"), []byte("secret"), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, album := range []string{"", ".", "..", "../x", "/etc", "a/../..", ".git", "a/.b"} {
		if _, err := store.Cover(album); !errors.Is(err, ErrNotFound) {
			t.Errorf("Cover(%q) = %v, want ErrNotFound", album, err)
		}
	}
	if err := os.Symlink(outside, filepath.Join(folder, "link")); err != nil {
		t.Skipf("no symlinks here: %v", err)
	}
	if _, err := store.Cover("link"); !errors.Is(err, ErrNotFound) {
		t.Errorf("Cover of a link = %v, want ErrNotFound", err)
	}
	if err := add(store, "link", "a.flac", "x", false); !errors.Is(err, ErrExists) {
		t.Errorf("upload into a link = %v, want ErrExists", err)
	}
	if albums, err := store.Albums(); err != nil || len(albums) != 0 {
		t.Errorf("Albums = %v, %v, want none", albums, err)
	}
}

func TestStore_AlbumsListsEveryDepthWithCoverVersions(t *testing.T) {
	folder := t.TempDir()
	store := newStore(folder)
	for _, name := range []string{"Artist/Album", ".hidden"} {
		if err := os.MkdirAll(filepath.Join(folder, name), 0o700); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(folder, "Artist/Album/cover.png"), []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
	albums, err := store.Albums()
	if err != nil || len(albums) != 2 || albums[0].Folder != "Artist" || albums[0].Cover != nil ||
		albums[1].Folder != "Artist/Album" || albums[1].Cover == nil {
		t.Errorf("Albums = %+v, %v, want Artist without and Artist/Album with a cover", albums, err)
	}
}

func TestStore_CoverFileOpensOnlyPictures(t *testing.T) {
	folder := t.TempDir()
	store := newStore(folder)
	for _, name := range []string{"art-2.JPEG", "notes.txt"} {
		if err := add(store, "album", name, "one", false); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(folder, "album", ".art.jpg"), []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(folder, "album", "dir.png"), 0o700); err != nil {
		t.Fatal(err)
	}
	picture, err := store.CoverFile("album", "art-2.JPEG")
	if err != nil {
		t.Fatal(err)
	}
	defer picture.Close()
	if got, err := io.ReadAll(picture); err != nil || string(got) != "one" {
		t.Errorf("picture %q, %v, want one", got, err)
	}
	for _, name := range []string{"", "notes.txt", ".art.jpg", "dir.png", "gone.png", "../album/art-2.JPEG"} {
		if _, err := store.CoverFile("album", name); !errors.Is(err, ErrNotFound) {
			t.Errorf("CoverFile(%q) = %v, want ErrNotFound", name, err)
		}
	}
}
