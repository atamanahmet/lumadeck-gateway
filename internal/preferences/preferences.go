// Package preferences keeps the choices an admin makes in the page.
package preferences

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"sync"

	"github.com/atamanahmet/lumadeck-gateway/internal/atomicfile"
)

const (
	fileName  = "preferences.json"
	maxTypes  = 32
	maxOffset = 3000
)

// ErrUploadType is a list of upload types that cannot be saved.
var ErrUploadType = errors.New("upload types are at most 32 endings of 1 to 10 letters a-z and digits, without m3u and m3u8")

// ErrLyricsOffset is a lyrics offset that cannot be saved.
var ErrLyricsOffset = errors.New("lyrics offset is -3000 to 3000 milliseconds")

var typeName = regexp.MustCompile(`^[a-z0-9]{1,10}$`)

type saved struct {
	Compression  bool     `json:"compression"`
	UploadTypes  []string `json:"upload_types"`
	LyricsOffset int      `json:"lyrics_offset_ms"`
}

// Change holds the choices to save. A nil field stays as it is.
type Change struct {
	Compression  *bool
	UploadTypes  []string
	LyricsOffset *int
}

// Store is the preferences file in one folder.
type Store struct {
	folder  string
	mutex   sync.Mutex
	current saved
}

/**
 * Load reads the preferences in folder. What the file does not hold is the
 * default, compression on and the common audio types.
 */
func Load(folder string) (*Store, error) {
	store := &Store{folder: folder, current: saved{Compression: true, UploadTypes: defaultTypes()}}
	data, err := os.ReadFile(filepath.Join(folder, fileName))
	if errors.Is(err, fs.ErrNotExist) {
		return store, nil
	}
	if err == nil {
		err = json.Unmarshal(data, &store.current)
	}
	if err == nil {
		if store.current.UploadTypes == nil {
			store.current.UploadTypes = defaultTypes()
		}
		store.current.UploadTypes, err = cleanTypes(store.current.UploadTypes)
	}
	if err == nil {
		err = checkOffset(store.current.LyricsOffset)
	}
	if err != nil {
		return nil, fmt.Errorf("read preferences: %w", err)
	}
	return store, nil
}

// Compression tells whether replies and page files are compressed.
func (s *Store) Compression() bool {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	return s.current.Compression
}

/**
 * UploadTypes are the file endings an upload takes, without the dot.
 */
func (s *Store) UploadTypes() []string {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	return slices.Clone(s.current.UploadTypes)
}

/**
 * LyricsOffset is the default lyrics timing offset in milliseconds.
 */
func (s *Store) LyricsOffset() int {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	return s.current.LyricsOffset
}

/**
 * Update saves the change. Nothing is saved when a choice is invalid.
 */
func (s *Store) Update(change Change) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	next := s.current
	if change.Compression != nil {
		next.Compression = *change.Compression
	}
	if change.UploadTypes != nil {
		cleaned, err := cleanTypes(change.UploadTypes)
		if err != nil {
			return err
		}
		next.UploadTypes = cleaned
	}
	if change.LyricsOffset != nil {
		if err := checkOffset(*change.LyricsOffset); err != nil {
			return err
		}
		next.LyricsOffset = *change.LyricsOffset
	}
	data, err := json.Marshal(next)
	if err != nil {
		return fmt.Errorf("encode preferences: %w", err)
	}
	if err := atomicfile.Write(s.folder, fileName, data); err != nil {
		return fmt.Errorf("save preferences: %w", err)
	}
	s.current = next
	return nil
}

func defaultTypes() []string {
	return []string{"flac", "mp3", "wav", "ogg", "opus", "m4a", "aac"}
}

func checkOffset(milliseconds int) error {
	if milliseconds < -maxOffset || milliseconds > maxOffset {
		return ErrLyricsOffset
	}
	return nil
}

// cleanTypes checks list and removes repeated entries.
func cleanTypes(list []string) ([]string, error) {
	cleaned := []string{}
	for _, name := range list {
		if !typeName.MatchString(name) || name == "m3u" || name == "m3u8" {
			return nil, ErrUploadType
		}
		if !slices.Contains(cleaned, name) {
			cleaned = append(cleaned, name)
		}
	}
	if len(cleaned) > maxTypes {
		return nil, ErrUploadType
	}
	return cleaned, nil
}
