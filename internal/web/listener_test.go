package web

import (
	"net"
	"net/netip"
	"testing"
)

type fakeConnection struct {
	net.Conn
	from   string
	closed bool
}

func (c *fakeConnection) RemoteAddr() net.Addr {
	return net.TCPAddrFromAddrPort(netip.MustParseAddrPort(c.from))
}

func (c *fakeConnection) Close() error {
	c.closed = true
	return nil
}

type fakeListener struct {
	net.Listener
	waiting []*fakeConnection
}

func (l *fakeListener) Accept() (net.Conn, error) {
	if len(l.waiting) == 0 {
		return nil, net.ErrClosed
	}
	next := l.waiting[0]
	l.waiting = l.waiting[1:]
	return next, nil
}

// from returns count connections from address.
func from(address string, count int) []*fakeConnection {
	made := make([]*fakeConnection, count)
	for i := range made {
		made[i] = &fakeConnection{from: address}
	}
	return made
}

// acceptAll accepts until the listener has no more.
func acceptAll(limited net.Listener) []net.Conn {
	var open []net.Conn
	for {
		accepted, err := limited.Accept()
		if err != nil {
			return open
		}
		open = append(open, accepted)
	}
}

func TestLimit_RefusesOutsideAndExtraConnections(t *testing.T) {
	outside := from("203.0.113.5:1000", 1)
	greedy := from("192.168.1.3:1000", maxPerAddress+1)
	inner := &fakeListener{waiting: append(outside, greedy...)}
	limited := Limit(inner, nil)

	open := acceptAll(limited)
	if len(open) != maxPerAddress || !outside[0].closed || !greedy[maxPerAddress].closed {
		t.Fatalf("one address: open %d, want %d and the rest closed", len(open), maxPerAddress)
	}

	inner.waiting = append(from("192.168.1.4:1000", maxPerAddress), from("192.168.1.5:1000", maxPerAddress)...)
	if got := len(open) + len(acceptAll(limited)); got != maxConnections {
		t.Fatalf("all addresses: open %d, want %d", got, maxConnections)
	}

	open[0].Close()
	open[0].Close()
	inner.waiting = from("[fe80::1]:1000", 2)
	if got := len(acceptAll(limited)); got != 1 {
		t.Errorf("after one Close accepted %d, want 1", got)
	}
}

func TestLimit_AllowsGlobalIPv6OnlyFromOwnNetwork(t *testing.T) {
	addresses := func() ([]net.Addr, error) {
		var made []net.Addr
		for _, text := range []string{"2001:db8:1:2::10/64", "2001:db8:9::1/32"} {
			ip, network, err := net.ParseCIDR(text)
			if err != nil {
				return nil, err
			}
			network.IP = ip
			made = append(made, network)
		}
		return made, nil
	}
	own := from("[2001:db8:1:2::99]:1000", 1)
	neighbour := from("[2001:db8:1:3::99]:1000", 1)
	wide := from("[2001:db8:9:9::1]:1000", 1)
	inner := &fakeListener{waiting: append(append(own, neighbour...), wide...)}

	open := acceptAll(Limit(inner, addresses))

	if len(open) != 1 || own[0].closed || !neighbour[0].closed || !wide[0].closed {
		t.Errorf("open %d, want only the address of the own network", len(open))
	}
}
