package upstream

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"net"
	"strconv"
	"time"
)

// ReplyLimit is the longest wait for the reply to a command.
const ReplyLimit = 30 * time.Second

// Commands sends requests to one service on a shared connection, one at a time.
type Commands struct {
	path  string
	limit time.Duration
	turn  chan struct{}
	open  *connection
	last  uint64
}

type connection struct {
	net.Conn
	received chan []byte
}

// NewCommands returns a sender for the service at path.
func NewCommands(path string, limit time.Duration) *Commands {
	return &Commands{path: path, limit: limit, turn: make(chan struct{}, 1)}
}

// Do sends request and returns the reply with the id of the request. A request is
// never sent twice, because a command could then run twice.
func (c *Commands) Do(ctx context.Context, request map[string]json.RawMessage) (map[string]json.RawMessage, error) {
	select {
	case c.turn <- struct{}{}:
	case <-ctx.Done():
		return nil, ctx.Err()
	}
	defer func() { <-c.turn }()
	if err := c.connect(ctx); err != nil {
		return nil, err
	}
	c.last++
	id := json.RawMessage(strconv.Quote(strconv.FormatUint(c.last, 10)))
	numbered := maps.Clone(request)
	numbered["id"] = id
	line, err := json.Marshal(numbered)
	if err != nil {
		return nil, fmt.Errorf("encode request: %w", err)
	}
	reply, err := c.exchange(line, id)
	if err != nil {
		c.drop()
		return nil, err
	}
	reply["id"] = request["id"]
	return reply, nil
}

// Close closes the connection.
func (c *Commands) Close() {
	c.turn <- struct{}{}
	defer func() { <-c.turn }()
	c.drop()
}

// connect keeps the open connection, or makes one when the service closed it.
func (c *Commands) connect(ctx context.Context) error {
	if c.open != nil {
		select {
		case <-c.open.received:
			c.drop()
		default:
			return nil
		}
	}
	dialed, err := dial(ctx, c.path)
	if err != nil {
		return fmt.Errorf("connect: %w", err)
	}
	opened := &connection{Conn: dialed, received: make(chan []byte)}
	go opened.read()
	c.open = opened
	return nil
}

// read passes on each line until the connection ends.
func (c *connection) read() {
	defer close(c.received)
	scanner := lines(c)
	for scanner.Scan() {
		c.received <- bytes.Clone(scanner.Bytes())
	}
}

// drop closes the connection and waits for its reader.
func (c *Commands) drop() {
	if c.open == nil {
		return
	}
	c.open.Close()
	for range c.open.received {
	}
	c.open = nil
}

// exchange sends line and waits for its reply. Events are skipped. A service
// answers "id": null when it cannot read a request.
func (c *Commands) exchange(line []byte, id json.RawMessage) (map[string]json.RawMessage, error) {
	if err := send(c.open, line); err != nil {
		return nil, fmt.Errorf("send request: %w", err)
	}
	timeout := time.NewTimer(c.limit)
	defer timeout.Stop()
	for {
		select {
		case <-timeout.C:
			return nil, errors.New("no reply in time")
		case received, ok := <-c.open.received:
			if !ok {
				return nil, errors.New("connection closed before the reply")
			}
			var reply map[string]json.RawMessage
			if err := json.Unmarshal(received, &reply); err != nil {
				return nil, fmt.Errorf("decode reply: %w", err)
			}
			if _, event := reply["event"]; event {
				continue
			}
			if got := string(reply["id"]); got != string(id) && got != "null" {
				return nil, fmt.Errorf("reply has id %s, want %s", got, id)
			}
			return reply, nil
		}
	}
}
