package music

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"
)

// ErrNotFound means the music folder has no such album or cover.
var ErrNotFound = errors.New("not found")

// Album is one folder below the music folder. Cover is the version of its cover,
// or nil when it has none.
type Album struct {
	Folder string  `json:"folder"`
	Cover  *string `json:"cover"`
}

// File is one file of an album.
type File struct {
	Name string `json:"name"`
	Size int64  `json:"size"`
}

// Cover is an open cover image. The caller closes it.
type Cover struct {
	io.ReadSeekCloser
	Info    fs.FileInfo
	Version string
}

// Albums returns every folder below the music folder. Hidden folders and
// symbolic links are left out.
func (s *Store) Albums() ([]Album, error) {
	albums := []Album{}
	root, err := os.OpenRoot(s.folder)
	if errors.Is(err, fs.ErrNotExist) {
		return albums, nil
	}
	if err != nil {
		return nil, fmt.Errorf("open music folder: %w", err)
	}
	defer root.Close()
	err = fs.WalkDir(root.FS(), ".", func(folder string, entry fs.DirEntry, err error) error {
		if err != nil || !entry.IsDir() || folder == "." {
			return err
		}
		if strings.HasPrefix(entry.Name(), ".") || !utf8.ValidString(entry.Name()) {
			return fs.SkipDir
		}
		album := Album{Folder: folder}
		_, info, err := findCover(root, folder)
		switch {
		case err == nil:
			current := version(info)
			album.Cover = &current
		case !errors.Is(err, ErrNotFound):
			return err
		}
		albums = append(albums, album)
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list albums: %w", err)
	}
	return albums, nil
}

// Files returns the visible files of the folder album.
func (s *Store) Files(album string) ([]File, error) {
	root, err := s.openAlbum(album)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	entries, err := fs.ReadDir(root.FS(), album)
	if err != nil {
		return nil, fmt.Errorf("list album: %w", err)
	}
	files := []File{}
	for _, entry := range entries {
		if !entry.Type().IsRegular() || strings.HasPrefix(entry.Name(), ".") || !utf8.ValidString(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if errors.Is(err, fs.ErrNotExist) {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("list album: %w", err)
		}
		files = append(files, File{Name: entry.Name(), Size: info.Size()})
	}
	return files, nil
}

// Cover opens the cover of the folder album.
func (s *Store) Cover(album string) (Cover, error) {
	root, err := s.openAlbum(album)
	if err != nil {
		return Cover{}, err
	}
	defer root.Close()
	name, info, err := findCover(root, album)
	if err != nil {
		return Cover{}, err
	}
	return openImage(root, name, info)
}

/**
 * CoverFile opens the picture name of the folder album. A hidden file, a symbolic
 * link and other kinds of file are not found.
 */
func (s *Store) CoverFile(album, name string) (Cover, error) {
	if !plainName(name) || !slices.Contains(pictures, strings.ToLower(filepath.Ext(name))) {
		return Cover{}, ErrNotFound
	}
	root, err := s.openAlbum(album)
	if err != nil {
		return Cover{}, err
	}
	defer root.Close()
	target := path.Join(album, name)
	info, err := root.Lstat(target)
	if errors.Is(err, fs.ErrNotExist) || (err == nil && !info.Mode().IsRegular()) {
		return Cover{}, ErrNotFound
	}
	if err != nil {
		return Cover{}, fmt.Errorf("find picture: %w", err)
	}
	return openImage(root, target, info)
}

// openImage opens the image file name, which info describes.
func openImage(root *os.Root, name string, info fs.FileInfo) (Cover, error) {
	file, err := root.Open(name)
	if err != nil {
		return Cover{}, fmt.Errorf("open image: %w", err)
	}
	return Cover{ReadSeekCloser: file, Info: info, Version: version(info)}, nil
}

// openAlbum opens the music folder after it checked that album is a folder below
// it, with no hidden part and no symbolic link on the way.
func (s *Store) openAlbum(album string) (*os.Root, error) {
	if album == "." || !fs.ValidPath(album) || strings.HasPrefix(album, ".") || strings.Contains(album, "/.") {
		return nil, ErrNotFound
	}
	root, err := os.OpenRoot(s.folder)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("open music folder: %w", err)
	}
	walked := ""
	for part := range strings.SplitSeq(album, "/") {
		walked = path.Join(walked, part)
		info, err := root.Lstat(walked)
		if err == nil && info.IsDir() {
			continue
		}
		root.Close()
		if err == nil || errors.Is(err, fs.ErrNotExist) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("find album: %w", err)
	}
	return root, nil
}

// findCover returns the path of the cover in folder. A symbolic link is no cover.
func findCover(root *os.Root, folder string) (string, fs.FileInfo, error) {
	for _, cover := range covers {
		name := path.Join(folder, cover)
		info, err := root.Lstat(name)
		if errors.Is(err, fs.ErrNotExist) {
			continue
		}
		if err != nil {
			return "", nil, fmt.Errorf("find cover: %w", err)
		}
		if info.Mode().IsRegular() {
			return name, info, nil
		}
	}
	return "", nil, ErrNotFound
}

// version changes when the cover file changes.
func version(info fs.FileInfo) string {
	return strconv.FormatInt(info.ModTime().UnixNano(), 36) + "-" + strconv.FormatInt(info.Size(), 36)
}
