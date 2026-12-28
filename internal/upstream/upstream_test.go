package upstream

import (
	"bufio"
	"context"
	"encoding/json"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// serve runs a fake service and gives each connection to handle. It does not use
// t.TempDir, which can be too long for a socket path.
func serve(t *testing.T, handle func(net.Conn, *bufio.Scanner)) string {
	t.Helper()
	folder, err := os.MkdirTemp("", "lg")
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(folder, "s")
	listener, err := net.Listen("unix", path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		listener.Close()
		os.RemoveAll(folder)
	})
	go func() {
		for {
			accepted, err := listener.Accept()
			if err != nil {
				return
			}
			go func() {
				defer accepted.Close()
				handle(accepted, bufio.NewScanner(accepted))
			}()
		}
	}()
	return path
}

func request() map[string]json.RawMessage {
	return map[string]json.RawMessage{"v": []byte("1"), "id": []byte(`"mine"`), "cmd": []byte(`"player.play"`)}
}

// Each connection answers one request, then closes like a restarted service. The
// test waits until the reader has seen that end.
func TestCommands_MapsTheIDAndConnectsAgain(t *testing.T) {
	path := serve(t, func(connection net.Conn, scanner *bufio.Scanner) {
		if scanner.Scan() {
			connection.Write([]byte(`{"v":1,"event":"state"}` + "\n" + `{"v":1,"id":"` + id(scanner) + `","ok":true}` + "\n"))
		}
	})
	commands := NewCommands(path, time.Second)
	defer commands.Close()
	reply, err := commands.Do(context.Background(), request())
	if err != nil || string(reply["id"]) != `"mine"` || string(reply["ok"]) != "true" {
		t.Fatalf("Do = %s, %v", reply, err)
	}
	for range commands.open.received {
	}
	if reply, err = commands.Do(context.Background(), request()); err != nil || string(reply["id"]) != `"mine"` {
		t.Errorf("Do after restart = %s, %v", reply, err)
	}
}

func TestCommands_FailsWithoutAReply(t *testing.T) {
	silent := serve(t, func(_ net.Conn, scanner *bufio.Scanner) {
		for scanner.Scan() {
		}
	})
	for _, path := range []string{silent, filepath.Join(t.TempDir(), "gone")} {
		commands := NewCommands(path, 50*time.Millisecond)
		if reply, err := commands.Do(context.Background(), request()); err == nil {
			t.Errorf("Do(%s) = %s, want an error", path, reply)
		}
		commands.Close()
	}
}

// id returns the id of the request that scanner read.
func id(scanner *bufio.Scanner) string {
	var got struct{ ID string }
	if err := json.Unmarshal(scanner.Bytes(), &got); err != nil {
		return ""
	}
	return got.ID
}

// take reads events until one is from source and has data.
func take(t *testing.T, subscription *Subscription, source, data string) {
	t.Helper()
	limit := time.After(5 * time.Second)
	for {
		select {
		case <-subscription.Ready:
		case <-limit:
			t.Fatalf("no %s event %s", source, data)
		}
		for _, event := range subscription.Take() {
			if event.Source == source && string(event.Data) == data {
				return
			}
		}
	}
}

func TestFeed_SharesEventsAndDisconnectsAfterTheLastSubscriber(t *testing.T) {
	left := make(chan struct{})
	const state = `{"v":1,"event":"state","data":{}}`
	path := serve(t, func(connection net.Conn, scanner *bufio.Scanner) {
		scanner.Scan()
		connection.Write([]byte(`{"v":1,"id":"1","ok":true}` + "\n" + state + "\n"))
		scanner.Scan()
		close(left)
	})
	feed := NewFeed([]Source{{Name: "player", Path: path}}, time.After)
	defer feed.Close()

	first := feed.Subscribe()
	take(t, first, "player", state)
	second := feed.Subscribe()
	take(t, second, "player", state)
	first.Close()
	second.Close()
	select {
	case <-left:
	case <-time.After(5 * time.Second):
		t.Error("connection still open")
	}
}
