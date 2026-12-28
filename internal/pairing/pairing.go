// Package pairing keeps the join request and the paired devices on disk.
package pairing

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"math/big"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/atamanahmet/lumadeck-gateway/internal/atomicfile"
)

const (
	RequestLifetime = 2 * time.Minute
	GuestLifetime   = 24 * time.Hour

	maxName    = 40
	tokenBytes = 32

	requestFile = "request.json"
	claimedFile = "request.claimed"
	deviceDir   = "devices"
)

var (
	// ErrName is a device name that cannot be stored.
	ErrName = errors.New("name must be 1 to 40 printable characters")
	// ErrTaken is a name that another device has.
	ErrTaken = errors.New("name is already in use")
	// ErrBusy means another device waits to be accepted.
	ErrBusy = errors.New("another device is asking, try again in 2 minutes")
	// ErrNoRequest means no device with that number waits.
	ErrNoRequest = errors.New("no request with that number")
)

// Role is what a device may do. A higher role may do all a lower one may.
type Role int

// The roles, from the least to the most.
const (
	Guest Role = iota + 1
	User
	Admin
)

var roleNames = map[Role]string{Guest: "guest", User: "user", Admin: "admin"}

// String returns the name of the role.
func (r Role) String() string {
	return roleNames[r]
}

// ParseRole returns the role called name.
func ParseRole(name string) (Role, error) {
	for role, got := range roleNames {
		if got == name {
			return role, nil
		}
	}
	return 0, fmt.Errorf("role %q is not guest, user or admin", name)
}

// Device is a paired device. Expires is zero for one that stays.
type Device struct {
	Name    string    `json:"name"`
	Role    Role      `json:"role"`
	Expires time.Time `json:"expires,omitzero"`
}

// Request is a device that waits to be accepted.
type Request struct {
	Name    string    `json:"name"`
	Number  string    `json:"number"`
	Hash    string    `json:"hash"`
	Expires time.Time `json:"expires"`
}

// Store is the pairing state in one folder.
type Store struct {
	folder string
	now    func() time.Time
	mutex  sync.Mutex
}

// New returns the store in folder. The gateway and the commands use that folder at
// the same time.
func New(folder string, now func() time.Time) *Store {
	return &Store{folder: folder, now: now}
}

// Ask stores a request to join and returns the token of the device and the number
// to compare. The token works once the request is accepted. previous is the token
// the device already has, which lets it replace its own request.
func (s *Store) Ask(name, previous string) (token, number string, err error) {
	name = strings.TrimSpace(name)
	if !validName(name) {
		return "", "", ErrName
	}
	s.mutex.Lock()
	defer s.mutex.Unlock()
	waiting, found, err := s.Pending()
	if err != nil {
		return "", "", err
	}
	if own, ok := tokenHash(previous); found && (!ok || own != waiting.Hash) {
		return "", "", ErrBusy
	}
	raw := make([]byte, tokenBytes)
	if _, err := rand.Read(raw); err != nil {
		return "", "", fmt.Errorf("make token: %w", err)
	}
	picked, err := rand.Int(rand.Reader, big.NewInt(10_000))
	if err != nil {
		return "", "", fmt.Errorf("make number: %w", err)
	}
	number = fmt.Sprintf("%04d", picked)
	data, err := json.Marshal(Request{Name: name, Number: number, Hash: hash(raw), Expires: s.now().Add(RequestLifetime)})
	if err != nil {
		return "", "", fmt.Errorf("encode request: %w", err)
	}
	if err := atomicfile.Write(s.folder, requestFile, data); err != nil {
		return "", "", err
	}
	return base64.RawURLEncoding.EncodeToString(raw), number, nil
}

// Pending returns the request that waits, if there is one.
func (s *Store) Pending() (Request, bool, error) {
	return s.read(filepath.Join(s.folder, requestFile))
}

// read returns the request in the file at path. A request with more time left
// than a new one is ignored, because the clock was set back.
func (s *Store) read(path string) (Request, bool, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return Request{}, false, nil
	}
	if err != nil {
		return Request{}, false, fmt.Errorf("read request: %w", err)
	}
	var request Request
	if err := json.Unmarshal(data, &request); err != nil {
		return Request{}, false, fmt.Errorf("decode request: %w", err)
	}
	if left := request.Expires.Sub(s.now()); left <= 0 || left > RequestLifetime {
		return Request{}, false, nil
	}
	return request, true, nil
}

// Accept pairs the waiting device that shows number. A guest ends after
// GuestLifetime.
func (s *Store) Accept(number string, role Role) error {
	if role.String() == "" {
		return fmt.Errorf("unknown role %d", role)
	}
	return s.claim(number, func(request Request) error {
		devices, err := s.Devices()
		if err != nil {
			return err
		}
		if slices.ContainsFunc(devices, func(device Device) bool { return device.Name == request.Name }) {
			return ErrTaken
		}
		device := Device{Name: request.Name, Role: role}
		if role == Guest {
			device.Expires = s.now().Add(GuestLifetime)
		}
		data, err := json.Marshal(device)
		if err != nil {
			return fmt.Errorf("encode device: %w", err)
		}
		return atomicfile.Write(filepath.Join(s.folder, deviceDir), request.Hash, data)
	})
}

// Reject drops the waiting request that shows number.
func (s *Store) Reject(number string) error {
	return s.claim(number, func(Request) error { return nil })
}

// claim runs use on the request that shows number. The file is renamed first, so
// only one process handles a request. It is put back when the number is not the
// expected one or use fails, unless a newer request exists.
func (s *Store) claim(number string, use func(Request) error) error {
	active, claimed := filepath.Join(s.folder, requestFile), filepath.Join(s.folder, claimedFile)
	err := os.Rename(active, claimed)
	if errors.Is(err, fs.ErrNotExist) {
		return ErrNoRequest
	}
	if err != nil {
		return fmt.Errorf("claim request: %w", err)
	}
	defer os.Remove(claimed)
	request, found, err := s.read(claimed)
	if err != nil {
		return err
	}
	if !found {
		return ErrNoRequest
	}
	if request.Number != number {
		err = ErrNoRequest
	} else {
		err = use(request)
	}
	if err != nil {
		if linked := os.Link(claimed, active); linked != nil && !errors.Is(linked, fs.ErrExist) {
			return errors.Join(err, fmt.Errorf("keep request: %w", linked))
		}
	}
	return err
}

// Find returns the device that has token. A guest past its time is not found.
func (s *Store) Find(token string) (Device, bool, error) {
	name, ok := tokenHash(token)
	if !ok {
		return Device{}, false, nil
	}
	return s.device(filepath.Join(s.folder, deviceDir, name))
}

// device reads the device file at path and removes it when its time is over.
func (s *Store) device(path string) (Device, bool, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return Device{}, false, nil
	}
	if err != nil {
		return Device{}, false, fmt.Errorf("read device: %w", err)
	}
	var device Device
	if err := json.Unmarshal(data, &device); err != nil {
		return Device{}, false, fmt.Errorf("decode device %s: %w", path, err)
	}
	if !device.Expires.IsZero() && !s.now().Before(device.Expires) {
		if err := os.Remove(path); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return Device{}, false, fmt.Errorf("remove guest: %w", err)
		}
		return Device{}, false, nil
	}
	return device, true, nil
}

// Devices returns the paired devices, sorted by name.
func (s *Store) Devices() ([]Device, error) {
	files, err := s.files()
	if err != nil {
		return nil, err
	}
	devices := make([]Device, 0, len(files))
	for _, device := range files {
		devices = append(devices, device)
	}
	slices.SortFunc(devices, func(a, b Device) int { return strings.Compare(a.Name, b.Name) })
	return devices, nil
}

// Unpair removes the device called name and returns how many it removed.
func (s *Store) Unpair(name string) (int, error) {
	name = strings.TrimSpace(name)
	files, err := s.files()
	if err != nil {
		return 0, err
	}
	removed := 0
	for path, device := range files {
		if device.Name != name {
			continue
		}
		if err := os.Remove(path); err != nil {
			return removed, fmt.Errorf("remove device: %w", err)
		}
		removed++
	}
	return removed, nil
}

// files maps the path of each device file to its device.
func (s *Store) files() (map[string]Device, error) {
	folder := filepath.Join(s.folder, deviceDir)
	entries, err := os.ReadDir(folder)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("list devices: %w", err)
	}
	devices := map[string]Device{}
	for _, entry := range entries {
		if strings.HasSuffix(entry.Name(), ".tmp") {
			continue
		}
		path := filepath.Join(folder, entry.Name())
		device, found, err := s.device(path)
		if err != nil {
			return nil, err
		}
		if found {
			devices[path] = device
		}
	}
	return devices, nil
}

// tokenHash returns the file name of the device with token.
func tokenHash(token string) (string, bool) {
	raw, err := base64.RawURLEncoding.DecodeString(token)
	if err != nil || len(raw) != tokenBytes {
		return "", false
	}
	return hash(raw), true
}

// validName keeps control characters out of the device list in a terminal.
func validName(name string) bool {
	if !utf8.ValidString(name) || name == "" || utf8.RuneCountInString(name) > maxName {
		return false
	}
	return !strings.ContainsFunc(name, func(r rune) bool { return !unicode.IsPrint(r) })
}

func hash(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}
