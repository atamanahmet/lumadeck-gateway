package web

import (
	"log"
	"net"
	"net/netip"
	"slices"
	"sync"
)

const (
	maxConnections = 16
	maxPerAddress  = 6
)

// Limit returns a listener that closes connections from outside the local network,
// and new ones while maxConnections are open, or maxPerAddress from one address.
// The addresses function lists the addresses of this machine with their networks.
func Limit(inner net.Listener, addresses func() ([]net.Addr, error)) net.Listener {
	return &listener{Listener: inner, addresses: addresses, open: map[netip.Addr]int{}}
}

type listener struct {
	net.Listener
	addresses func() ([]net.Addr, error)
	mutex     sync.Mutex
	open      map[netip.Addr]int
	total     int
}

// Accept returns the next connection that is allowed.
func (l *listener) Accept() (net.Conn, error) {
	for {
		accepted, err := l.Listener.Accept()
		if err != nil {
			return nil, err
		}
		if from, ok := l.local(accepted.RemoteAddr()); ok && l.take(from) {
			return &connection{Conn: accepted, release: sync.OnceFunc(func() { l.free(from) })}, nil
		}
		accepted.Close()
	}
}

// take counts a connection from address, unless a limit is reached.
func (l *listener) take(address netip.Addr) bool {
	l.mutex.Lock()
	defer l.mutex.Unlock()
	if l.total >= maxConnections || l.open[address] >= maxPerAddress {
		return false
	}
	l.total++
	l.open[address]++
	return true
}

func (l *listener) free(address netip.Addr) {
	l.mutex.Lock()
	defer l.mutex.Unlock()
	l.total--
	if l.open[address]--; l.open[address] == 0 {
		delete(l.open, address)
	}
}

type connection struct {
	net.Conn
	release func()
}

// Close closes the connection and frees its place.
func (c *connection) Close() error {
	defer c.release()
	return c.Conn.Close()
}

// local returns the address of a client that is private, link local, this
// machine, or an IPv6 address in a network of this machine.
func (l *listener) local(address net.Addr) (netip.Addr, bool) {
	from, err := netip.ParseAddrPort(address.String())
	if err != nil {
		return netip.Addr{}, false
	}
	ip := from.Addr().Unmap()
	if ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLoopback() {
		return ip, true
	}
	return ip, ip.Is6() && ip.IsGlobalUnicast() && l.onLink(ip)
}

// onLink reports whether ip is in an IPv6 network of this machine that is no
// wider than a /64, the size of one home network.
func (l *listener) onLink(ip netip.Addr) bool {
	addresses, err := l.addresses()
	if err != nil {
		log.Printf("read addresses: %v", err)
		return false
	}
	return slices.ContainsFunc(addresses, func(address net.Addr) bool {
		prefix, err := netip.ParsePrefix(address.String())
		return err == nil && prefix.Bits() >= 64 && prefix.Contains(ip)
	})
}
