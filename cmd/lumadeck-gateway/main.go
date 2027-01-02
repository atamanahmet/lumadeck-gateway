// Command lumadeck-gateway gives a phone access to the player and the screen.
package main

import (
	"context"
	"crypto/tls"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/button"
	"github.com/atamanahmet/lumadeck-gateway/internal/certificate"
	"github.com/atamanahmet/lumadeck-gateway/internal/config"
	"github.com/atamanahmet/lumadeck-gateway/internal/music"
	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
	"github.com/atamanahmet/lumadeck-gateway/internal/power"
	"github.com/atamanahmet/lumadeck-gateway/internal/preferences"
	"github.com/atamanahmet/lumadeck-gateway/internal/ui"
	"github.com/atamanahmet/lumadeck-gateway/internal/units"
	"github.com/atamanahmet/lumadeck-gateway/internal/upstream"
	"github.com/atamanahmet/lumadeck-gateway/internal/web"
)

const usage = "usage: lumadeck-gateway serve [-port 8443] [-player socket] [-screen socket] | " +
	"requests | accept <number> guest|user|admin | devices | unpair <name>"

func main() {
	log.SetFlags(0)
	if err := run(os.Args[1:], os.Stdout); err != nil {
		log.Fatal(err)
	}
}

func run(args []string, out io.Writer) error {
	if len(args) == 0 {
		return errors.New(usage)
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	settings, err := config.Load(filepath.Join(home, ".config/lumadeck/gateway.json"), home, os.Getenv("XDG_RUNTIME_DIR"))
	if err != nil {
		return err
	}
	store := pairing.New(settings.Folder, time.Now)
	switch {
	case args[0] == "serve":
		return serve(args[1:], settings, store)
	case args[0] == "requests" && len(args) == 1:
		request, found, err := store.Pending()
		if err != nil {
			return err
		}
		if found {
			fmt.Fprintf(out, "%s %s\n", request.Number, request.Name)
		}
	case args[0] == "accept" && len(args) == 3:
		role, err := pairing.ParseRole(args[2])
		if err != nil {
			return err
		}
		return store.Accept(args[1], role)
	case args[0] == "devices" && len(args) == 1:
		devices, err := store.Devices()
		if err != nil {
			return err
		}
		for _, device := range devices {
			fmt.Fprintf(out, "%s %s\n", device.Role, device.Name)
		}
	case args[0] == "unpair" && len(args) == 2:
		removed, err := store.Unpair(args[1])
		if err != nil {
			return err
		}
		if removed == 0 {
			return fmt.Errorf("no device called %q", args[1])
		}
		fmt.Fprintf(out, "removed %d\n", removed)
	default:
		return errors.New(usage)
	}
	return nil
}

// serve serves HTTPS until a signal or a failure.
func serve(args []string, settings config.Config, store *pairing.Store) error {
	flags := flag.NewFlagSet("serve", flag.ContinueOnError)
	port := flags.Int("port", settings.Port, "port to listen on")
	playerSocket := flags.String("player", settings.Player, "socket of the player")
	screenSocket := flags.String("screen", settings.Screen, "socket of the screen")
	if err := flags.Parse(args); err != nil {
		return err
	}
	names, err := localNames()
	if err != nil {
		return err
	}
	names.Hosts = append(names.Hosts, settings.Hosts...)
	loaded, err := certificate.Load(settings.Folder, names, time.Now())
	if err != nil {
		return err
	}
	choices, err := preferences.Load(settings.Folder)
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	player := upstream.NewCommands(*playerSocket, upstream.ReplyLimit)
	defer player.Close()
	slow := upstream.NewCommands(*playerSocket, upstream.ReplyLimit)
	defer slow.Close()
	screen := upstream.NewCommands(*screenSocket, upstream.ReplyLimit)
	defer screen.Close()
	feed := upstream.NewFeed([]upstream.Source{
		{Name: "player", Path: *playerSocket, Topics: []string{"state", "position", "disc", "library"}},
		{Name: "screen", Path: *screenSocket, Topics: []string{"screen", "animations"}},
	}, time.After)
	defer feed.Close()
	deck := power.New(player, screen)
	if settings.Button != "" {
		defer watchButton(settings.Button, func() {
			if err := deck.Toggle(ctx); err != nil {
				log.Printf("button: %v", err)
			}
		})()
	}
	server := &http.Server{
		Handler: web.Handler(web.Config{
			Page:        ui.Files,
			Devices:     store,
			Known:       func(host string) bool { return loaded.Leaf.VerifyHostname(host) == nil },
			Player:      web.WithSlow(player, slow),
			Screen:      screen,
			Feed:        feed,
			Power:       deck,
			Music:       music.New(settings.Music, choices.UploadTypes),
			Units:       units.New(),
			Preferences: choices,
			Terminal:    settings.Terminal,
			Check:       func() <-chan time.Time { return time.After(20 * time.Second) },
		}),
		TLSConfig:         &tls.Config{Certificates: []tls.Certificate{loaded}, MinVersion: tls.VersionTLS12},
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       time.Minute,
		BaseContext:       func(net.Listener) context.Context { return ctx },
	}
	defer context.AfterFunc(ctx, func() { server.Close() })()
	log.Printf("certificate folder: %s", settings.Folder)
	log.Printf("certificate names: %s %v", strings.Join(loaded.Leaf.DNSNames, " "), loaded.Leaf.IPAddresses)
	if missing := certificate.Missing(loaded.Leaf, names); len(missing) > 0 {
		log.Printf("WARNING: the certificate does not cover %s, a browser using one of these will warn. "+
			"For a new one stop the gateway, delete ca.crt, server.crt and server.key in the certificate folder, "+
			"start it and install ca.crt again.", strings.Join(missing, " "))
	}
	listener, err := net.Listen("tcp", ":"+strconv.Itoa(*port))
	if err != nil {
		return fmt.Errorf("serve: %w", err)
	}
	log.Printf("listening on port %d", *port)
	if err := server.ServeTLS(web.Limit(listener, net.InterfaceAddrs), "", ""); !errors.Is(err, http.ErrServerClosed) {
		return fmt.Errorf("serve: %w", err)
	}
	return nil
}

// watchButton calls press for each press of the button at path, and returns a
// function that stops. A missing button is logged, the gateway runs without it.
func watchButton(path string, press func()) (stop func()) {
	device, err := os.OpenFile(path, os.O_RDONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		log.Printf("button: %v", err)
		return func() {}
	}
	done := make(chan struct{})
	go func() {
		defer close(done)
		if err := button.Watch(device, press); !errors.Is(err, os.ErrClosed) {
			log.Print(err)
		}
	}()
	return func() {
		if err := device.Close(); err != nil {
			log.Printf("button: %v", err)
		}
		<-done
	}
}

// localNames returns the .local name of this machine and its private addresses.
func localNames() (certificate.Names, error) {
	host, err := os.Hostname()
	if err != nil {
		return certificate.Names{}, fmt.Errorf("read host name: %w", err)
	}
	host = strings.TrimSuffix(strings.ToLower(host), ".local") + ".local"
	addresses, err := net.InterfaceAddrs()
	if err != nil {
		return certificate.Names{}, fmt.Errorf("read addresses: %w", err)
	}
	names := certificate.Names{Hosts: []string{host}}
	for _, address := range addresses {
		if network, ok := address.(*net.IPNet); ok && network.IP.IsPrivate() {
			names.Addresses = append(names.Addresses, network.IP)
		}
	}
	return names, nil
}
