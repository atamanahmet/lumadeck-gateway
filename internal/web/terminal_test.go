package web

import (
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"
)

func TestTerminal_ForwardsWithoutTheCookie(t *testing.T) {
	socket := filepath.Join(t.TempDir(), "t.sock")
	listener, err := net.Listen("unix", socket)
	if err != nil {
		t.Fatal(err)
	}
	program := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, r.URL.Path+" cookie="+r.Header.Get("Cookie"))
	})}
	go program.Serve(listener)
	defer program.Close()
	never := func() <-chan time.Time { return nil }
	server := httptest.NewTLSServer(terminal(socket, &oneDevice{}, never))
	defer server.Close()

	request, err := http.NewRequest("GET", server.URL+"/terminal/", nil)
	if err != nil {
		t.Fatal(err)
	}
	request.AddCookie(&http.Cookie{Name: cookieName, Value: "secret"})
	response, err := server.Client().Do(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	body, err := io.ReadAll(response.Body)
	if err != nil || string(body) != "/terminal/ cookie=" {
		t.Errorf("program got %q, %v", body, err)
	}
}

func TestTerminal_OpenConnectionEndsWhenTheAdminIsRemoved(t *testing.T) {
	socket := filepath.Join(t.TempDir(), "t.sock")
	listener, err := net.Listen("unix", socket)
	if err != nil {
		t.Fatal(err)
	}
	program := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		connection, buffered, err := http.NewResponseController(w).Hijack()
		if err != nil {
			return
		}
		defer connection.Close()
		io.WriteString(connection, "HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n")
		io.Copy(connection, buffered)
	})}
	go program.Serve(listener)
	defer program.Close()
	devices, check := &oneDevice{}, make(chan time.Time)
	server := httptest.NewTLSServer(terminal(socket, devices, func() <-chan time.Time { return check }))
	defer server.Close()

	request, err := http.NewRequest("GET", server.URL+"/terminal/ws", nil)
	if err != nil {
		t.Fatal(err)
	}
	request.Header.Set("Connection", "Upgrade")
	request.Header.Set("Upgrade", "websocket")
	request.Header.Set("Origin", server.URL)
	request.AddCookie(&http.Cookie{Name: cookieName, Value: "token"})
	response, err := server.Client().Transport.RoundTrip(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	open, ok := response.Body.(io.ReadWriteCloser)
	if response.StatusCode != http.StatusSwitchingProtocols || !ok {
		t.Fatalf("upgrade = %d", response.StatusCode)
	}
	echo := make([]byte, 2)
	if _, err := io.WriteString(open, "ls"); err != nil {
		t.Fatal(err)
	}
	if _, err := io.ReadFull(open, echo); err != nil || string(echo) != "ls" {
		t.Fatalf("echo %q, %v", echo, err)
	}

	devices.unpaired.Store(true)
	check <- time.Time{}
	ended := make(chan struct{})
	go func() {
		defer close(ended)
		io.Copy(io.Discard, open)
	}()
	select {
	case <-ended:
	case <-time.After(5 * time.Second):
		t.Error("connection stays open after the admin is removed")
	}
}
