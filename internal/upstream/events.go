package upstream

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"time"
)

const (
	firstWait   = time.Second
	longestWait = 30 * time.Second
)

// Source is one service and the events wanted from it.
type Source struct {
	Name   string
	Path   string
	Topics []string
}

// sink takes what a subscribed connection reports.
type sink struct {
	connected func()
	event     func(name string, line []byte)
	lost      func()
}

// follow keeps a subscription to source until ctx ends. The wait before a new
// connection doubles from firstWait to longestWait.
func follow(ctx context.Context, source Source, after func(time.Duration) <-chan time.Time, to sink) {
	pause, logged := firstWait, false
	for {
		connected := false
		err := listen(ctx, source, sink{
			connected: func() { connected = true; to.connected() },
			event:     to.event,
		})
		to.lost()
		if ctx.Err() != nil {
			return
		}
		if connected {
			pause, logged = firstWait, false
		}
		if !logged {
			log.Printf("%s events: %v", source.Name, err)
			logged = true
		}
		select {
		case <-ctx.Done():
			return
		case <-after(pause):
		}
		pause = min(2*pause, longestWait)
	}
}

// listen subscribes once and reports events until the connection ends.
func listen(ctx context.Context, source Source, to sink) error {
	connection, err := dial(ctx, source.Path)
	if err != nil {
		return fmt.Errorf("connect: %w", err)
	}
	defer connection.Close()
	defer context.AfterFunc(ctx, func() { connection.Close() })()
	request, err := json.Marshal(map[string]any{
		"v": 1, "id": "1", "cmd": "subscribe", "args": map[string]any{"topics": source.Topics},
	})
	if err != nil {
		return fmt.Errorf("encode subscribe: %w", err)
	}
	if err := send(connection, request); err != nil {
		return fmt.Errorf("subscribe: %w", err)
	}
	return receive(connection, to)
}

// receive reports each line of a subscribed connection until it ends.
func receive(connection io.Reader, to sink) error {
	scanner := lines(connection)
	for scanner.Scan() {
		var message struct {
			Event string `json:"event"`
			OK    *bool  `json:"ok"`
		}
		var compact bytes.Buffer
		if err := errors.Join(json.Unmarshal(scanner.Bytes(), &message), json.Compact(&compact, scanner.Bytes())); err != nil {
			return fmt.Errorf("decode line: %w", err)
		}
		switch {
		case message.Event != "":
			to.event(message.Event, compact.Bytes())
		case message.OK != nil && *message.OK:
			to.connected()
		default:
			return errors.New("subscribe was refused")
		}
	}
	if err := scanner.Err(); err != nil {
		return fmt.Errorf("read events: %w", err)
	}
	return errors.New("connection closed")
}
