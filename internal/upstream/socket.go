// Package upstream talks to the player and the screen over their sockets.
package upstream

import (
	"bufio"
	"context"
	"io"
	"net"
	"time"
)

const (
	// MaxLine is the longest line of both protocols.
	MaxLine    = 256 * 1024
	dialLimit  = 5 * time.Second
	writeLimit = 10 * time.Second
)

func dial(ctx context.Context, path string) (net.Conn, error) {
	dialer := net.Dialer{Timeout: dialLimit}
	return dialer.DialContext(ctx, "unix", path)
}

func lines(source io.Reader) *bufio.Scanner {
	scanner := bufio.NewScanner(source)
	scanner.Buffer(nil, MaxLine)
	return scanner
}

// send writes one line with a time limit.
func send(connection net.Conn, line []byte) error {
	if err := connection.SetWriteDeadline(time.Now().Add(writeLimit)); err != nil {
		return err
	}
	_, err := connection.Write(append(line, '\n'))
	return err
}
