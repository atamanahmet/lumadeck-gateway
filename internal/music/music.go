// Package music stores uploaded music files in one folder.
package music

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	// MaxSize is the largest file the store takes.
	MaxSize = 1 << 30
	// reserve is the disk space an upload may not use.
	reserve = 500 << 20
	maxName = 200
)

var endings = []string{".flac", ".mp3", ".wav", ".ogg", ".opus", ".m4a", ".aac"}

var (
	// ErrName is a file name the store does not take.
	ErrName = errors.New("not a music file name, use flac, mp3, wav, ogg, opus, m4a or aac")
	// ErrExists means the folder has a file of that name.
	ErrExists = errors.New("a file with that name exists")
	// ErrSize means the file is empty, too large or does not fit on the disk.
	ErrSize = errors.New("file is empty, over 1 GB or the disk is too full")
)

// Store is the music folder.
type Store struct {
	folder string
	free   func(folder string) (uint64, error)
}

// New returns the store in folder.
func New(folder string) *Store {
	return &Store{folder: folder, free: freeSpace}
}

// Add saves size bytes of data as name. It never replaces a file, and a failed
// upload leaves nothing behind.
func (s *Store) Add(name string, size int64, data io.Reader) error {
	if !validName(name) {
		return ErrName
	}
	if size <= 0 || size > MaxSize {
		return ErrSize
	}
	if err := os.MkdirAll(s.folder, 0o700); err != nil {
		return fmt.Errorf("make music folder: %w", err)
	}
	free, err := s.free(s.folder)
	if err != nil {
		return fmt.Errorf("read free space: %w", err)
	}
	if free < uint64(size)+reserve {
		return ErrSize
	}
	target := filepath.Join(s.folder, name)
	if _, err := os.Lstat(target); err == nil {
		return ErrExists
	} else if !errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("find file: %w", err)
	}
	file, err := os.CreateTemp(s.folder, "*.part")
	if err != nil {
		return fmt.Errorf("create file: %w", err)
	}
	defer os.Remove(file.Name())
	written, err := io.Copy(file, io.LimitReader(data, size))
	if err == nil && written != size {
		err = io.ErrUnexpectedEOF
	}
	if err == nil {
		err = file.Sync()
	}
	if err = errors.Join(err, file.Close()); err != nil {
		return fmt.Errorf("write file: %w", err)
	}
	if err := os.Link(file.Name(), target); errors.Is(err, fs.ErrExist) {
		return ErrExists
	} else if err != nil {
		return fmt.Errorf("keep file: %w", err)
	}
	return nil
}

// validName allows a plain file name of a music file, with no folder part.
func validName(name string) bool {
	if !utf8.ValidString(name) || len(name) > maxName || strings.HasPrefix(name, ".") {
		return false
	}
	if strings.ContainsFunc(name, func(r rune) bool { return r == '/' || r == '\\' || !unicode.IsPrint(r) }) {
		return false
	}
	return slices.Contains(endings, strings.ToLower(filepath.Ext(name)))
}
