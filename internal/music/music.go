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
	"sync"
	"unicode"
	"unicode/utf8"
)

const (
	// MaxSize is the largest file the store takes.
	MaxSize = 1 << 30
	// reserve is the disk space an upload may not use.
	reserve = 500 << 20
	maxName = 200
	// lyrics is the ending of a lyrics file, the player finds it only in lowercase.
	lyrics    = ".lrc"
	maxLyrics = 1 << 20
	// playlist is the file the player keeps its playlist in.
	playlist = "Saved.m3u"
)

// covers are the file names of an album cover, the first one found is used.
var covers = []string{"cover.jpg", "cover.png"}

var pictures = []string{".jpg", ".jpeg", ".png"}

var (
	// ErrName is a file name the music folder does not take.
	ErrName = errors.New("not a file name or type that uploads take")
	// ErrAlbumName is a name an album upload does not take.
	ErrAlbumName = errors.New("not a usable file or folder name")
	// ErrExists means the name is taken.
	ErrExists = errors.New("a file with that name exists")
	// ErrSize means the file is empty, too large or does not fit on the disk.
	ErrSize = errors.New("file is empty, over 1 GB or the disk is too full")
	// ErrLyricsSize means a lyrics file is too large.
	ErrLyricsSize = errors.New("lyrics files are at most 1 MB")
)

// Replace says which files an upload may replace. Music and other pictures are
// never replaced.
type Replace struct {
	Cover  bool
	Lyrics bool
}

// Store is the music folder.
type Store struct {
	folder string
	types  func() []string
	space  func(folder string) (free, total uint64, err error)
	// keeping lets one upload at a time give its file the final name.
	keeping sync.Mutex
}

/**
 * New returns the store in folder. types gives the file endings, without the
 * dot, that an upload takes now.
 */
func New(folder string, types func() []string) *Store {
	return &Store{folder: folder, types: types, space: diskSpace}
}

// Add saves size bytes of data as the music or lyrics file name in the folder
// itself. Only lyrics are replaced, and only when replace allows it. A failed
// upload leaves nothing behind and keeps the old file.
func (s *Store) Add(name string, size int64, data io.Reader, replace Replace) error {
	if !plainName(name) {
		return ErrName
	}
	name, err := s.accept(name, size)
	if err != nil {
		return err
	}
	root, err := s.prepare(size)
	if err != nil {
		return err
	}
	defer root.Close()
	return s.save(root, name, size, data, replace.Lyrics && isLyrics(name))
}

/**
 * AddToAlbum saves size bytes of data as name in the folder album, which it makes
 * when there is none. It takes pictures, lyrics and the upload types. Only a cover
 * and lyrics are replaced, and only when replace allows it. A failed upload leaves
 * nothing behind and keeps the old file.
 */
func (s *Store) AddToAlbum(album, name string, size int64, data io.Reader, replace Replace) (err error) {
	if !plainName(album) || !plainName(name) || strings.EqualFold(album, playlist) || strings.EqualFold(name, playlist) {
		return ErrAlbumName
	}
	name, err = s.accept(name, size, pictures...)
	if err != nil {
		return err
	}
	root, err := s.prepare(size)
	if err != nil {
		return err
	}
	defer root.Close()
	switch mkdirErr := root.Mkdir(album, 0o700); {
	case mkdirErr == nil:
		defer func() {
			if err == nil {
				return
			}
			if left := root.Remove(album); !errors.Is(left, fs.ErrExist) {
				err = errors.Join(err, left)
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
		return s.save(root, target, size, data, replace.Lyrics && isLyrics(name))
	}
	var others []string
	for _, cover := range covers {
		if cover == name {
			continue
		}
		other := path.Join(album, cover)
		if found, err := exists(root, other); err != nil {
			return err
		} else if found && !replace.Cover {
			return ErrExists
		}
		others = append(others, other)
	}
	return s.save(root, target, size, data, replace.Cover, others...)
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

/**
 * accept checks the type of name and returns the name to save it under. Lyrics
 * are always taken, with a lowercase ending. The others are more endings to take.
 */
func (s *Store) accept(name string, size int64, others ...string) (string, error) {
	ending := filepath.Ext(name)
	if isLyrics(name) {
		if size > maxLyrics {
			return "", ErrLyricsSize
		}
		return strings.TrimSuffix(name, ending) + lyrics, nil
	}
	if !slices.Contains(others, strings.ToLower(ending)) && !s.takes(name) {
		return "", ErrName
	}
	return name, nil
}

// isLyrics tells whether name has the lyrics ending, in any case.
func isLyrics(name string) bool {
	return strings.EqualFold(filepath.Ext(name), lyrics)
}

// takes tells whether the ending of name is an upload type.
func (s *Store) takes(name string) bool {
	ending, found := strings.CutPrefix(strings.ToLower(filepath.Ext(name)), ".")
	return found && slices.Contains(s.types(), ending)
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

/**
 * save writes data to a hidden file next to target, then gives it that name. The
 * rivals are other names for the same thing, only replace removes them.
 */
func (s *Store) save(root *os.Root, target string, size int64, data io.Reader, replace bool, rivals ...string) error {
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
	s.keeping.Lock()
	defer s.keeping.Unlock()
	if !replace {
		for _, rival := range rivals {
			if found, err := exists(root, rival); err != nil {
				return err
			} else if found {
				return ErrExists
			}
		}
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
	for _, rival := range rivals {
		if err := root.Remove(rival); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return fmt.Errorf("remove old cover: %w", err)
		}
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
