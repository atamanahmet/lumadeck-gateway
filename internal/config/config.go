// Package config reads the settings file of the gateway.
package config

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"os"
	"path/filepath"
	"strings"
)

// Config is what the settings file can change.
type Config struct {
	Port   int      `json:"port"`
	Player string   `json:"player"`
	Screen string   `json:"screen"`
	Folder string   `json:"folder"`
	Hosts  []string `json:"hosts"`
	// Music is the folder for uploaded music.
	Music string `json:"music"`
	// Terminal is the socket of the web terminal.
	Terminal string `json:"terminal"`
	// Button is the input device of the standby button. Empty means none.
	Button string `json:"button"`
}

// Load returns the settings in the file at path over the defaults for home and
// the runtime folder. A missing file means the defaults.
func Load(path, home, runtime string) (Config, error) {
	config := Config{
		Port:   8443,
		Folder: filepath.Join(home, ".local/share/lumadeck/gateway"),
		Music:  filepath.Join(home, "Music"),
	}
	if runtime != "" {
		config.Player = filepath.Join(runtime, "lumadeck", "player.sock")
		config.Screen = filepath.Join(runtime, "lumadeck", "screen.sock")
		config.Terminal = filepath.Join(runtime, "lumadeck", "terminal.sock")
	}
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return config, nil
	}
	if err != nil {
		return Config{}, fmt.Errorf("read config: %w", err)
	}
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	err = decoder.Decode(&config)
	if err == nil && decoder.Decode(&struct{}{}) != io.EOF {
		err = errors.New("text after the object")
	}
	if err == nil {
		err = config.check()
	}
	if err != nil {
		return Config{}, fmt.Errorf("config %s: %w", path, err)
	}
	return config, nil
}

// check refuses values the gateway cannot use.
func (c Config) check() error {
	if c.Port < 1 || c.Port > 65535 {
		return fmt.Errorf("port %d is not 1 to 65535", c.Port)
	}
	for _, folder := range []string{c.Folder, c.Music} {
		if !filepath.IsAbs(folder) {
			return fmt.Errorf("folder %q is not a full path", folder)
		}
	}
	for _, host := range c.Hosts {
		if host == "" || strings.ContainsAny(host, ":/ ") || net.ParseIP(host) != nil {
			return fmt.Errorf("host %q is not a host name", host)
		}
	}
	return nil
}
