package preferences

import (
	"errors"
	"slices"
	"strconv"
	"testing"
)

func TestStore_UpdateKeepsWhatIsNotGivenAndRefusesBadTypes(t *testing.T) {
	folder := t.TempDir()
	store, err := Load(folder)
	if err != nil {
		t.Fatal(err)
	}
	if got := store.UploadTypes(); !slices.Equal(got, defaultTypes()) {
		t.Errorf("UploadTypes() of no file = %v, want %v", got, defaultTypes())
	}
	off := false
	if err := store.Update(Change{Compression: &off}); err != nil {
		t.Fatal(err)
	}
	if err := store.Update(Change{UploadTypes: []string{"ape", "flac", "ape"}}); err != nil {
		t.Fatal(err)
	}
	many := make([]string, maxTypes+1)
	for i := range many {
		many[i] = "t" + strconv.Itoa(i)
	}
	on := true
	for _, list := range [][]string{{""}, {".mp3"}, {"MP3"}, {"abcdefghijk"}, {"m3u"}, {"flac", "m3u8"}, many} {
		if err := store.Update(Change{Compression: &on, UploadTypes: list}); !errors.Is(err, ErrUploadType) {
			t.Errorf("Update(%v) = %v, want ErrUploadType", list, err)
		}
	}
	again, err := Load(folder)
	if err != nil {
		t.Fatal(err)
	}
	if got, want := again.UploadTypes(), []string{"ape", "flac"}; again.Compression() || !slices.Equal(got, want) {
		t.Errorf("saved %v, %v, want false, %v", again.Compression(), got, want)
	}
	if err := again.Update(Change{UploadTypes: []string{}}); err != nil {
		t.Fatal(err)
	}
	empty, err := Load(folder)
	if err != nil {
		t.Fatal(err)
	}
	if got := empty.UploadTypes(); got == nil || len(got) != 0 {
		t.Errorf("UploadTypes() after an empty list = %#v, want an empty list", got)
	}
}
