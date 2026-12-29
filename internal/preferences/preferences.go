// Package preferences keeps the choices an admin makes in the page.
package preferences

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sync"

	"github.com/atamanahmet/lumadeck-gateway/internal/atomicfile"
)

const fileName = "preferences.json"

type saved struct {
	Compression bool `json:"compression"`
}

// Store is the preferences file in one folder.
type Store struct {
	folder  string
	mutex   sync.Mutex
	current saved
}

// Load reads the preferences in folder. A missing file means compression is on.
func Load(folder string) (*Store, error) {
	store := &Store{folder: folder, current: saved{Compression: true}}
	data, err := os.ReadFile(filepath.Join(folder, fileName))
	if errors.Is(err, fs.ErrNotExist) {
		return store, nil
	}
	if err == nil {
		err = json.Unmarshal(data, &store.current)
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

// SetCompression saves the choice.
func (s *Store) SetCompression(on bool) error {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	next := s.current
	next.Compression = on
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
