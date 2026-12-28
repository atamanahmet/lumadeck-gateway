package certificate

import (
	"bytes"
	"crypto/ecdsa"
	"crypto/x509"
	"encoding/pem"
	"net"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"testing"
	"time"
)

var names = Names{Hosts: []string{"pi.local"}, Addresses: []net.IP{net.IPv4(192, 168, 1, 2)}}

func TestLoad_ServerCertificateIsTrustedThroughTheAuthority(t *testing.T) {
	folder, now := t.TempDir(), time.Now()
	loaded, err := Load(folder, names, now)
	if err != nil {
		t.Fatal(err)
	}
	authority, err := os.ReadFile(filepath.Join(folder, authorityFile))
	if err != nil {
		t.Fatal(err)
	}
	roots := x509.NewCertPool()
	if !roots.AppendCertsFromPEM(authority) {
		t.Fatal("authority file has no certificate")
	}
	for _, name := range []string{"pi.local", "192.168.1.2"} {
		options := x509.VerifyOptions{Roots: roots, DNSName: name, CurrentTime: now}
		if _, err := loaded.Leaf.Verify(options); err != nil {
			t.Errorf("Verify(%s) = %v, want nil", name, err)
		}
	}
	if got := loaded.Leaf.NotAfter.Sub(loaded.Leaf.NotBefore); got > 825*24*time.Hour {
		t.Errorf("lifetime %v, want at most 825 days", got)
	}
}

func TestLoad_KeepsNoAuthorityKey(t *testing.T) {
	folder := t.TempDir()
	if _, err := Load(folder, names, time.Now()); err != nil {
		t.Fatal(err)
	}
	entries, err := os.ReadDir(folder)
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, entry := range entries {
		got = append(got, entry.Name())
	}
	want := []string{authorityFile, serverFile, keyFile}
	if !slices.Equal(got, want) {
		t.Errorf("files %v, want %v", got, want)
	}
	authority := readPEM(t, folder, authorityFile)
	certificate, err := x509.ParseCertificate(authority.Bytes)
	if err != nil {
		t.Fatal(err)
	}
	key, err := x509.ParsePKCS8PrivateKey(readPEM(t, folder, keyFile).Bytes)
	if err != nil {
		t.Fatal(err)
	}
	signer, ok := key.(*ecdsa.PrivateKey)
	if !ok || signer.PublicKey.Equal(certificate.PublicKey) {
		t.Error("stored key is the key of the authority")
	}
}

func TestLoad_KeyIsForTheOwnerOnly(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("no file modes on Windows")
	}
	folder := t.TempDir()
	if _, err := Load(folder, names, time.Now()); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(filepath.Join(folder, keyFile))
	if err != nil {
		t.Fatal(err)
	}
	if got := info.Mode().Perm(); got != 0o600 {
		t.Errorf("key mode %o, want 600", got)
	}
}

// readPEM returns the first block of the file called name.
func readPEM(t *testing.T, folder, name string) *pem.Block {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(folder, name))
	if err != nil {
		t.Fatal(err)
	}
	block, _ := pem.Decode(data)
	if block == nil {
		t.Fatalf("%s has no block", name)
	}
	return block
}

func TestLoad_KeepsTheCertificateAndRefusesAnExpiredOne(t *testing.T) {
	folder, now := t.TempDir(), time.Now()
	first, err := Load(folder, names, now)
	if err != nil {
		t.Fatal(err)
	}
	second, err := Load(folder, Names{Hosts: []string{"other.local"}}, now)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(first.Certificate[0], second.Certificate[0]) {
		t.Error("second Load made a new certificate, want the stored one")
	}
	if _, err := Load(folder, names, now.Add(900*24*time.Hour)); err == nil {
		t.Error("Load after expiry = nil, want an error")
	}
}

func TestMissing_ReturnsNamesTheCertificateDoesNotCover(t *testing.T) {
	loaded, err := Load(t.TempDir(), names, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if got := Missing(loaded.Leaf, names); len(got) != 0 {
		t.Errorf("Missing(same names) = %v, want none", got)
	}
	current := Names{Hosts: []string{"other.local"}, Addresses: []net.IP{net.IPv4(192, 168, 1, 3)}}
	if got := Missing(loaded.Leaf, current); !slices.Equal(got, []string{"other.local", "192.168.1.3"}) {
		t.Errorf("Missing = %v", got)
	}
}

func TestLoad_MakesNoCertificateWithoutAnAddress(t *testing.T) {
	folder := t.TempDir()
	if _, err := Load(folder, Names{Hosts: names.Hosts}, time.Now()); err == nil {
		t.Error("Load = nil, want an error")
	}
	if _, err := Load(folder, names, time.Now()); err != nil {
		t.Errorf("Load with an address = %v, want nil", err)
	}
}
