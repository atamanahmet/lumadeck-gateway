package web

import (
	"io"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/atamanahmet/lumadeck-gateway/internal/pairing"
	"github.com/atamanahmet/lumadeck-gateway/internal/upstream"
)

type oneDevice struct{ unpaired atomic.Bool }

// Find knows one admin until it is unpaired.
func (d *oneDevice) Find(string) (pairing.Device, bool, error) {
	return pairing.Device{Name: "phone", Role: pairing.Admin}, !d.unpaired.Load(), nil
}

func TestStream_EndsWhenTheDeviceIsUnpaired(t *testing.T) {
	devices := &oneDevice{}
	check := make(chan time.Time)
	feed := upstream.NewFeed(nil, time.After)
	server := httptest.NewTLSServer(stream(feed, devices, func() <-chan time.Time { return check }))
	defer server.Close()
	request, err := http.NewRequest("GET", server.URL, nil)
	if err != nil {
		t.Fatal(err)
	}
	request.AddCookie(&http.Cookie{Name: cookieName, Value: "token"})
	client := server.Client()
	client.Timeout = 5 * time.Second
	response, err := client.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	devices.unpaired.Store(true)
	check <- time.Time{}
	if body, err := io.ReadAll(response.Body); err != nil {
		t.Errorf("stream %q did not end: %v", body, err)
	}
}
