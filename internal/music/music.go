// Package music stores and lists the files of the music folder. Every path stays
// inside that folder.
package music

import (
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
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
	// playlist is the file the player keeps its playlist in.
	playlist = "Saved.m3u"
)

var endings = []string{".flac", ".mp3", ".wav", ".ogg", ".opus", ".m4a", ".aac"}

// covers are the file names of an album cover, the first one found is used.
var covers = []string{"cover.jpg", "cover.png"}

var (
	// ErrName is a file name the music folder does not take.
	ErrName = errors.New("not a music file name, use flac, mp3, wav, ogg, opus, m4a or aac")
	// ErrAlbumName is a name an album upload does not take.
	ErrAlbumName = errors.New("not a usable file or folder name")
	// ErrExists means the name is taken.
	ErrExists = errors.New("a file with that name exists")
	// ErrSize means the file is empty, too large or does not fit on the disk.
	ErrSize = errors.New("file is empty, over 1 GB or the disk is too full")
)

// Store is the music folder.
type Store struct {
	folder string
	space  func(folder string) (free, total uint64, err error)
}

// New returns the store in folder.
func New(folder string) *Store {
	return &Store{folder: folder, space: diskSpace}
}

// Add saves size bytes of data as the music file name in the folder itself. It
// never replaces a file, and a failed upload leaves nothing behind.
func (s *Store) Add(name string, size int64, data io.Reader) error {
	if !plainName(name) || !slices.Contains(endings, strings.ToLower(filepath.Ext(name))) {
		return ErrName
	}
	root, err := s.prepare(size)
	if err != nil {
		return err
	}
	defer root.Close()
	return save(root, name, size, data, false)
}

// AddToAlbum saves size bytes of data as name in the folder album, which it makes
// when there is none. Only a cover is replaced, and only when replaceCover is set.
// A failed upload leaves nothing behind.
func (s *Store) AddToAlbum(album, name string, size int64, data io.Reader, replaceCover bool) (err error) {
	if !plainName(album) || !plainName(name) || strings.EqualFold(album, playlist) || strings.EqualFold(name, playlist) {
		return ErrAlbumName
	}
	root, err := s.prepare(size)
	if err != nil {
		return err
	}
	defer root.Close()
	switch mkdirErr := root.Mkdir(album, 0o700); {
	case mkdirErr == nil:
		defer func() {
			if err != nil {
				err = errors.Join(err, root.Remove(album))
			}
		}()
	case !errors.Is(mkdirErr, fs.ErrExist):
		return fmt.Errorf("make album folder: %w", mkdirErr)
	}
	if info, err := root.Lstat(album); err != nil {
		return fmt.Errorf("find album folder: %w", err)
	} else if !info.IsDir() {
		return ErrExists
	}
	target := path.Join(album, name)
	if !slices.Contains(covers, name) {
		return save(root, target, size, data, false)
	}
	var others []string
	for _, cover := range covers {
		if cover == name {
			continue
		}
		other := path.Join(album, cover)
		if found, err := exists(root, other); err != nil {
			return err
		} else if found && !replaceCover {
			return ErrExists
		}
		others = append(others, other)
	}
	if err := save(root, target, size, data, replaceCover); err != nil {
		return err
	}
	for _, other := range others {
		if err := root.Remove(other); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return fmt.Errorf("remove old cover: %w", err)
		}
	}
	return nil
}

/**
 * Space makes the music folder and returns the free and total bytes of its file
 * system.
 */
func (s *Store) Space() (free, total uint64, err error) {
	if err := os.MkdirAll(s.folder, 0o700); err != nil {
		return 0, 0, fmt.Errorf("make music folder: %w", err)
	}
	free, total, err = s.space(s.folder)
	if err != nil {
		return 0, 0, fmt.Errorf("read free space: %w", err)
	}
	return free, total, nil
}

// prepare makes the music folder, checks size against it and opens it.
func (s *Store) prepare(size int64) (*os.Root, error) {
	if size <= 0 || size > MaxSize {
		return nil, ErrSize
	}
	free, _, err := s.Space()
	if err != nil {
		return nil, err
	}
	if free < uint64(size)+reserve {
		return nil, ErrSize
	}
	root, err := os.OpenRoot(s.folder)
	if err != nil {
		return nil, fmt.Errorf("open music folder: %w", err)
	}
	return root, nil
}

// save writes data to a hidden file next to target, then gives it that name.
func save(root *os.Root, target string, size int64, data io.Reader, replace bool) error {
	if found, err := exists(root, target); err != nil {
		return err
	} else if found && !replace {
		return ErrExists
	}
	part := path.Join(path.Dir(target), ".upload-"+rand.Text()+".part")
	file, err := root.OpenFile(part, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return fmt.Errorf("create file: %w", err)
	}
	defer root.Remove(part)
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
	keep := root.Link
	if replace {
		keep = root.Rename
	}
	if err := keep(part, target); errors.Is(err, fs.ErrExist) {
		return ErrExists
	} else if err != nil {
		return fmt.Errorf("keep file: %w", err)
	}
	return nil
}

// exists tells whether anything has the path name.
func exists(root *os.Root, name string) (bool, error) {
	_, err := root.Lstat(name)
	if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("find file: %w", err)
	}
	return true, nil
}

// plainName allows a visible, printable name with no folder part.
func plainName(name string) bool {
	if name == "" || !utf8.ValidString(name) || len(name) > maxName || strings.HasPrefix(name, ".") {
		return false
	}
	return !strings.ContainsFunc(name, func(r rune) bool { return r == '/' || r == '\\' || !unicode.IsPrint(r) })
}
